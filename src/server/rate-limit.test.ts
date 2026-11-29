import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "./db";
import { parseServerEnv } from "./env";
import type { StrictLimit } from "./rate-limit";
import {
  deleteExpiredRateLimits,
  limitFirst,
  limitStrictly,
} from "./rate-limit";
import { rateLimits } from "./schema";

// Against the local D1 with the shipped migrations, and the binding
// cloudflare.config.ts declares. The order inside /api/lead is tested in
// leads.test.ts.

const base = parseServerEnv(env);
const db = getDb(base.DB);
const NOW = new Date("2026-11-29T16:00:00.000Z");
const MINUTE = 60 * 1000;
const ROUTE = "/api/test";
const KEY = /^\/api\/test:[0-9a-f]{32}$/u;
const RULE: StrictLimit = { limit: 3, windowMs: 10 * MINUTE };

function from(ip: string | null): Request {
  const headers = new Headers();
  if (ip) {
    headers.set("cf-connecting-ip", ip);
  }
  return new Request(`https://leanmethodsmx.eddyhdzg.workers.dev${ROUTE}`, {
    method: "POST",
    headers,
  });
}

/** Statuses (null: go on) of the strict count, one request after another. */
async function strictly(
  requests: Request[],
  now = NOW,
  d1: D1Database = base.DB
): Promise<(number | null)[]> {
  return await requests.reduce<Promise<(number | null)[]>>(
    async (previous, request) => {
      const done = await previous;
      const refused = await limitStrictly(d1, request, ROUTE, RULE, now);
      return [...done, refused?.status ?? null];
    },
    Promise.resolve([])
  );
}

beforeEach(async () => {
  await base.DB.prepare("DELETE FROM rate_limits").run();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("limitStrictly", () => {
  it("counts every request, per address, route and window", async () => {
    const same = Array.from({ length: 4 }, () => from("192.0.2.1"));
    expect(await strictly(same)).toEqual([null, null, null, 429]);
    // Another address, and the next window, start from zero.
    expect(await strictly([from("192.0.2.2")])).toEqual([null]);
    const nextWindow = new Date(NOW.getTime() + 10 * MINUTE);
    expect(await strictly([from("192.0.2.1")], nextWindow)).toEqual([null]);
  });

  it("says when to come back", async () => {
    await strictly(Array.from({ length: 3 }, () => from("192.0.2.3")));
    const refused = await limitStrictly(
      base.DB,
      from("192.0.2.3"),
      ROUTE,
      RULE,
      new Date(NOW.getTime() + 4 * MINUTE)
    );
    expect(refused?.status).toBe(429);
    expect(refused?.headers.get("retry-after")).toBe("360");
    // scripts/smoke.mjs takes this body as an answer from /api/lead.
    expect(await refused?.json()).toEqual({ error: "rate-limited" });
  });

  it("counts an IPv6 address by its /64", async () => {
    const sameNetwork = [
      "2001:db8:1:2::1",
      "2001:db8:1:2:ffff::9",
      "2001:DB8:1:2::7",
      "2001:db8:1:2::42",
    ];
    expect(await strictly(sameNetwork.map(from))).toEqual([
      null,
      null,
      null,
      429,
    ]);
    expect(await strictly([from("2001:db8:1:3::1")])).toEqual([null]);
  });

  it("keys and logs the route with a hash, never the address", async () => {
    const logged: string[] = [];
    vi.spyOn(console, "log").mockImplementation((line: unknown) => {
      logged.push(String(line));
    });
    await strictly([from("192.0.2.33")]);
    const rows = await db.select().from(rateLimits);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.key).not.toContain("192.0.2.33");
    expect(logged.join("\n")).not.toContain("192.0.2.33");
    expect(JSON.parse(logged[0] ?? "{}")).toMatchObject({
      event: "rate_limit",
      gate: "counter",
      key: expect.stringMatching(KEY),
    });
  });

  it("lets the request by, under the binding's limit, when D1 cannot count", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = parseServerEnv({
      ...base,
      DB: {
        prepare() {
          throw new Error("D1 is down");
        },
      },
    }).DB;
    expect(await strictly([from("192.0.2.6")], NOW, broken)).toEqual([null]);
  });
});

describe("limitFirst", () => {
  it("asks the real binding, keyed by route and hashed address", async () => {
    // The binding counts in wall-clock minutes: start clear of a boundary.
    const intoMinute = Date.now() % 60_000;
    if (intoMinute > 50_000) {
      await new Promise((resolve) => setTimeout(resolve, 60_100 - intoMinute));
    }
    const statuses = await Array.from({ length: 6 }).reduce<
      Promise<(number | null)[]>
    >(async (previous) => {
      const done = await previous;
      const refused = await limitFirst(
        base.LEAD_RATE_LIMITER,
        from("192.0.2.40"),
        "/api/limit-first-test",
        "production"
      );
      return [...done, refused?.status ?? null];
    }, Promise.resolve([]));
    // The binding from cloudflare.config.ts: 5 a minute.
    expect(statuses).toEqual([null, null, null, null, null, 429]);
  }, 20_000);

  it("refuses in production without a binding to ask, and goes on in a preview", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const missing = await limitFirst(
      undefined,
      from("192.0.2.4"),
      ROUTE,
      "production"
    );
    expect(missing?.status).toBe(503);
    expect(
      await limitFirst(undefined, from("192.0.2.4"), ROUTE, "preview")
    ).toBeNull();
  });

  it("lets the request by, everywhere, when the binding throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    // A binding that throws must not block every request, nor roll back
    // every release canary (the smoke refuses a 503); limitStrictly's D1
    // count still limits what gets through.
    const throwing = {
      limit: () => Promise.reject(new Error("rate limiter down")),
    };
    expect(
      await limitFirst(throwing, from("192.0.2.4"), ROUTE, "production")
    ).toBeNull();
  });
});

describe("deleteExpiredRateLimits", () => {
  it("drops the rows of windows that have ended, and only those", async () => {
    await strictly([from("192.0.2.7")]);
    const later = new Date(NOW.getTime() + 25 * MINUTE);
    await strictly([from("192.0.2.8")], later);
    await deleteExpiredRateLimits(base.DB, later);
    const kept = await db.select().from(rateLimits);
    expect(kept).toHaveLength(1);
    expect(kept[0]?.expiresAt).toBe(
      new Date(NOW.getTime() + 30 * MINUTE).toISOString()
    );
  });
});
