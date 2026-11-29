import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "./db";
import { parseServerEnv } from "./env";
import type { RateLimitRule } from "./rate-limit";
import { deleteExpiredRateLimits, limitFirst } from "./rate-limit";
import { rateLimits } from "./schema";

// Against the local D1 with the shipped migrations. The binding here lets
// everything through, so the strict count is what is tested; the real
// binding's order is tested in leads.test.ts.

const base = parseServerEnv(env);
const db = getDb(base.DB);
const NOW = new Date("2026-11-29T16:00:00.000Z");
const MINUTE = 60 * 1000;
const KEY = /^\/api\/test:[0-9a-f]{32}$/u;
const allow = { limit: () => Promise.resolve({ success: true }) };

const RULE: RateLimitRule = {
  route: "/api/test",
  binding: allow,
  limit: 3,
  windowMs: 10 * MINUTE,
};

function from(ip: string | null): Request {
  const headers = new Headers();
  if (ip) {
    headers.set("cf-connecting-ip", ip);
  }
  return new Request("https://leanmethodsmx.eddyhdzg.workers.dev/api/test", {
    method: "POST",
    headers,
  });
}

/** Verdicts for requests sent one after another. */
async function verdicts(
  requests: Request[],
  envOverrides: Record<string, unknown> = {},
  rule: RateLimitRule = RULE,
  now = NOW
) {
  const scoped = parseServerEnv({ ...base, ...envOverrides });
  return await requests.reduce<Promise<string[]>>(async (previous, request) => {
    const done = await previous;
    return [...done, await limitFirst(scoped, request, rule, now)];
  }, Promise.resolve([]));
}

beforeEach(async () => {
  await base.DB.prepare("DELETE FROM rate_limits").run();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("limitFirst", () => {
  it("counts every request strictly, per address, route and window", async () => {
    const same = Array.from({ length: 4 }, () => from("192.0.2.1"));
    expect(await verdicts(same)).toEqual([
      "allowed",
      "allowed",
      "allowed",
      "limited",
    ]);
    // Another address, and the next window, start from zero.
    expect(await verdicts([from("192.0.2.2")])).toEqual(["allowed"]);
    const nextWindow = new Date(NOW.getTime() + 10 * MINUTE);
    expect(await verdicts([from("192.0.2.1")], {}, RULE, nextWindow)).toEqual([
      "allowed",
    ]);
  });

  it("counts an IPv6 address by its /64", async () => {
    const sameNetwork = [
      "2001:db8:1:2::1",
      "2001:db8:1:2:ffff::9",
      "2001:DB8:1:2::7",
    ];
    expect(
      await verdicts([...sameNetwork, "2001:db8:1:2::42"].map(from))
    ).toEqual(["allowed", "allowed", "allowed", "limited"]);
    expect(await verdicts([from("2001:db8:1:3::1")])).toEqual(["allowed"]);
  });

  it("keys and logs the route with a hash, never the address", async () => {
    const logged: string[] = [];
    vi.spyOn(console, "log").mockImplementation((line: unknown) => {
      logged.push(String(line));
    });
    await verdicts([from("192.0.2.33")]);
    const rows = await db.select().from(rateLimits);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.key).not.toContain("192.0.2.33");
    expect(logged.join("\n")).not.toContain("192.0.2.33");
    const event: unknown = JSON.parse(logged[0] ?? "{}");
    expect(event).toMatchObject({
      event: "rate_limit",
      gate: "counter",
      key: expect.stringMatching(KEY),
    });
  });

  it("refuses in production without a binding to ask, and goes on in a preview", async () => {
    const noBinding = { ...RULE, binding: undefined };
    expect(
      await verdicts(
        [from("192.0.2.4")],
        { DEPLOY_ENV: "production" },
        noBinding
      )
    ).toEqual(["unavailable"]);
    expect(
      await verdicts([from("192.0.2.4")], { DEPLOY_ENV: "preview" }, noBinding)
    ).toEqual(["allowed"]);
    // The preview still counted in D1.
    expect(await db.select().from(rateLimits)).toHaveLength(1);
  });

  it("refuses in production when the binding throws", async () => {
    const throwing = {
      limit: () => Promise.reject(new Error("rate limiter down")),
    };
    expect(
      await verdicts(
        [from("192.0.2.5")],
        { DEPLOY_ENV: "production" },
        {
          ...RULE,
          binding: throwing,
        }
      )
    ).toEqual(["unavailable"]);
  });

  it("falls back to the binding's limit when D1 cannot count", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = {
      prepare() {
        throw new Error("D1 is down");
      },
    };
    expect(
      await verdicts([from("192.0.2.6")], {
        DEPLOY_ENV: "production",
        DB: broken,
      })
    ).toEqual(["allowed"]);
  });
});

describe("deleteExpiredRateLimits", () => {
  it("drops the rows of windows that have ended, and only those", async () => {
    await verdicts([from("192.0.2.7")]);
    const later = new Date(NOW.getTime() + 25 * MINUTE);
    await verdicts([from("192.0.2.8")], {}, RULE, later);
    await deleteExpiredRateLimits(base.DB, later);
    const kept = await db.select().from(rateLimits);
    expect(kept).toHaveLength(1);
    expect(kept[0]?.expiresAt).toBe(
      new Date(NOW.getTime() + 30 * MINUTE).toISOString()
    );
  });
});
