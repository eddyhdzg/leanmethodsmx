import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseServerEnv } from "../env";
import { cloudflareAnalytics } from "./cloudflare-analytics";

const NOW = new Date("2026-11-29T05:30:00.000Z");
const TOKEN = "analytics-read-token";
const KV = parseServerEnv(env).ADMIN_CACHE;

const minutesLater = (minutes: number) =>
  new Date(NOW.getTime() + minutes * 60_000);

const GRAPHQL_BODY = {
  data: {
    viewer: {
      accounts: [
        {
          series: [
            {
              count: 12,
              sum: { visits: 5 },
              dimensions: { bucket: "2026-11-28T20:00:00Z" },
            },
            {
              count: 3,
              sum: { visits: 2 },
              dimensions: { bucket: "2026-11-29T04:00:00Z" },
            },
          ],
          pages: [
            { count: 9, dimensions: { key: "/" } },
            { count: 6, dimensions: { key: "/contacto" } },
          ],
          referrers: [
            { sum: { visits: 4 }, dimensions: { key: "google.com" } },
          ],
          countries: [{ count: 15, dimensions: { key: "MX" } }],
          devices: [
            { count: 10, dimensions: { key: "mobile" } },
            { count: 5, dimensions: { key: "desktop" } },
          ],
        },
      ],
    },
  },
  errors: null,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cloudflareAnalytics", () => {
  it("says not configured, and asks nothing, without a token", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    expect(await cloudflareAnalytics(undefined, KV, "7d", NOW)).toEqual({
      status: "not-configured",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks for this site's RUM, without bots or /admin, and fills every hour", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json(GRAPHQL_BODY));
    const result = await cloudflareAnalytics(TOKEN, KV, "24h", NOW);

    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect(new Headers(init?.headers).get("authorization")).toBe(
      `Bearer ${TOKEN}`
    );
    const sent = JSON.parse(String(init?.body));
    expect(sent.variables).toMatchObject({
      site: "a7585312fa9049359238dfbe3bf27f40",
      from: "2026-11-28T05:30:00.000Z",
      to: "2026-11-29T05:30:00.000Z",
    });
    expect(sent.query).toContain("rumPageloadEventsAdaptiveGroups");
    expect(sent.query).toContain('requestPath_notlike: "/admin%"');
    expect(sent.query).toContain("bot: 0");
    expect(sent.query).toContain("datetimeHour");

    if (result.status !== "ok") {
      throw new Error(`expected ok, got ${result.status}`);
    }
    expect(result.unit).toBe("hour");
    expect(result.series).toHaveLength(25);
    expect(result.visits).toBe(7);
    expect(result.pageViews).toBe(15);
    expect(
      result.series.find((point) => point.bucket === "2026-11-28T20:00:00Z")
    ).toEqual({ bucket: "2026-11-28T20:00:00Z", pageViews: 12, visits: 5 });
    expect(result.pages).toEqual([
      { key: "/", value: 9 },
      { key: "/contacto", value: 6 },
    ]);
    expect(result.referrers).toEqual([{ key: "google.com", value: 4 }]);
    expect(result.devices[0]).toEqual({ key: "mobile", value: 10 });
  });

  it("answers a repeat from the cache for five minutes", async () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const result = await cloudflareAnalytics(TOKEN, KV, "24h", NOW);
    expect(result.status).toBe("ok");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("turns GraphQL errors and HTTP failures into an error state", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({ data: null, errors: [{ message: "not authorized" }] })
    );
    expect(await cloudflareAnalytics(TOKEN, KV, "7d", NOW)).toEqual({
      status: "error",
      message: "not authorized",
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("nope", { status: 401 })
    );
    expect(await cloudflareAnalytics(TOKEN, KV, "30d", NOW)).toEqual({
      status: "error",
      message: "Cloudflare API 401",
    });
  });

  it("does not cache an error: the next load asks again", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error("timeout"))
      .mockImplementation(() => Promise.resolve(Response.json(GRAPHQL_BODY)));
    expect((await cloudflareAnalytics(TOKEN, KV, "7d", NOW)).status).toBe(
      "error"
    );
    expect((await cloudflareAnalytics(TOKEN, KV, "7d", NOW)).status).toBe("ok");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("asks again after five minutes", async () => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => Promise.resolve(Response.json(GRAPHQL_BODY)));
    await cloudflareAnalytics(TOKEN, KV, "24h", minutesLater(60));
    await cloudflareAnalytics(TOKEN, KV, "24h", minutesLater(64.9));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(
      await cloudflareAnalytics(TOKEN, KV, "24h", minutesLater(65))
    ).toMatchObject({ fetchedAt: minutesLater(65).toISOString() });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("serves the last good numbers when the API fails, whatever the failure", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json(GRAPHQL_BODY));
    const good = await cloudflareAnalytics(TOKEN, KV, "30d", NOW);
    expect(good.status).toBe("ok");

    fetch
      .mockRejectedValueOnce(new Error("timeout"))
      .mockResolvedValueOnce(new Response("down", { status: 503 }))
      .mockResolvedValueOnce(
        Response.json({ data: null, errors: [{ message: "rate limited" }] })
      );
    const later = minutesLater(60);
    expect(await cloudflareAnalytics(TOKEN, KV, "30d", later)).toEqual(good);
    expect(await cloudflareAnalytics(TOKEN, KV, "30d", later)).toEqual(good);
    expect(await cloudflareAnalytics(TOKEN, KV, "30d", later)).toEqual(good);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it("keeps the stale copy for a day", async () => {
    const put = vi.fn<KVNamespace["put"]>().mockResolvedValue();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(GRAPHQL_BODY)
    );
    const { ADMIN_CACHE } = parseServerEnv({
      DEPLOY_ENV: "production",
      DB: env.DB,
      ADMIN_CACHE: { get: () => Promise.resolve(null), put },
    });
    await cloudflareAnalytics(TOKEN, ADMIN_CACHE, "7d", NOW);
    expect(put).toHaveBeenCalledWith(
      "admin:cloudflare-analytics:v1:7d",
      expect.any(String),
      { expirationTtl: 86_400 }
    );
  });

  it("still answers from the API when KV fails or is not bound", async () => {
    vi.spyOn(console, "warn").mockReturnValue();
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => Promise.resolve(Response.json(GRAPHQL_BODY)));
    const { ADMIN_CACHE } = parseServerEnv({
      DEPLOY_ENV: "production",
      DB: env.DB,
      ADMIN_CACHE: {
        get: () => Promise.reject(new Error("KV down")),
        put: () => Promise.reject(new Error("KV down")),
      },
    });
    const broken = await cloudflareAnalytics(TOKEN, ADMIN_CACHE, "7d", NOW);
    const unbound = await cloudflareAnalytics(TOKEN, undefined, "7d", NOW);
    expect(broken.status).toBe("ok");
    expect(unbound.status).toBe("ok");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
