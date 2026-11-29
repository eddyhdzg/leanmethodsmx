import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { ServerEnv } from "./env";
import { handlePageview } from "./pageview";

const CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";
const VISITOR = "3f1c2b9e-1d2a-4c7e-9a8b-5e6f7a8b9c0d";
const HASH = /^[0-9a-f]{32}$/u;

type BeaconEnv = Pick<ServerEnv, "DEPLOY_ENV" | "DB" | "PAGEVIEW_RATE_LIMITER">;

const production: BeaconEnv = {
  DEPLOY_ENV: "production",
  DB: env.DB,
};

interface Row {
  country: string | null;
  is_owner: number;
  locale: string;
  path: string;
  referrer: string | null;
  visitor: string;
}

async function rows(): Promise<Row[]> {
  const { results } = await env.DB.prepare(
    "SELECT path, locale, referrer, country, visitor, is_owner FROM pageviews ORDER BY ts"
  ).all<Row>();
  return results;
}

/** Posts one beacon and waits for its write, as the runtime would. */
async function beacon(
  body: unknown,
  {
    agent = CHROME,
    cookie = "",
    serverEnv = production,
  }: {
    agent?: string;
    cookie?: string;
    serverEnv?: BeaconEnv | null;
  } = {}
) {
  const pending: Promise<unknown>[] = [];
  const response = await handlePageview(
    new Request("https://leanmethodsmx.eddyhdzg.workers.dev/api/pv", {
      method: "POST",
      headers: { "user-agent": agent, cookie },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    serverEnv,
    (promise) => pending.push(promise)
  );
  await Promise.all(pending);
  return response;
}

beforeEach(async () => {
  await env.DB.exec("DELETE FROM pageviews");
});

describe("POST /api/pv", () => {
  it("stores a public view with a hashed visitor, never the cookie", async () => {
    const response = await beacon({
      path: "/entrenamiento/green-belt?utm_source=x",
      referrer: "https://www.google.com/search?q=lean",
    });
    expect(response.status).toBe(204);
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("pv_vid=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=31536000");

    const [row] = await rows();
    expect(row).toMatchObject({
      path: "/entrenamiento/green-belt",
      locale: "es",
      referrer: "google.com",
      is_owner: 0,
    });
    expect(row?.visitor).toMatch(HASH);
    expect(cookie).not.toContain(row?.visitor ?? "missing");
  });

  it("keeps one visitor across views and sets no second cookie", async () => {
    const cookie = `pv_vid=${VISITOR}`;
    const first = await beacon({ path: "/" }, { cookie });
    await beacon({ path: "/en/training" }, { cookie });
    expect(first.headers.get("set-cookie")).toBeNull();
    const stored = await rows();
    expect(stored).toHaveLength(2);
    expect(new Set(stored.map((row) => row.visitor)).size).toBe(1);
    expect(stored.map((row) => row.locale)).toEqual(["es", "en"]);
    // Our own site is not a referrer.
    expect(stored.every((row) => row.referrer === null)).toBe(true);
  });

  it("marks an owner's browser so its views stay out of the stats", async () => {
    await beacon(
      { path: "/contacto" },
      { cookie: `pv_vid=${VISITOR}; pv_owner=1` }
    );
    expect((await rows())[0]?.is_owner).toBe(1);
  });

  it("writes nothing for an IP past its 60 views a minute", async () => {
    const refusing = {
      ...production,
      PAGEVIEW_RATE_LIMITER: {
        limit: () => Promise.resolve({ success: false }),
      },
    };
    const response = await beacon({ path: "/" }, { serverEnv: refusing });
    expect(response.status).toBe(204);
    expect(await rows()).toEqual([]);
  });

  it("drops /admin, bots, previews and garbage, and still answers 204", async () => {
    const answers = await Promise.all([
      beacon({ path: "/admin" }),
      beacon({ path: "/admin/entrar" }),
      beacon({ path: "/" }, { agent: "Googlebot/2.1" }),
      beacon({ path: "/" }, { agent: "" }),
      beacon(
        { path: "/" },
        { serverEnv: { DEPLOY_ENV: "preview", DB: env.DB } }
      ),
      beacon({ path: "/" }, { serverEnv: null }),
      beacon("not json"),
      beacon({ path: "https://evil.example/" }),
    ]);
    expect(answers.map((response) => response.status)).toEqual(
      Array.from({ length: 8 }, () => 204)
    );
    expect(await rows()).toEqual([]);
  });
});
