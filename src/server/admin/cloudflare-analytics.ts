import { z } from "zod";
import type { Granularity, Range } from "@/lib/admin-range";
import {
  bucketKey,
  granularity,
  rangeBuckets,
  rangeWindow,
} from "@/lib/admin-range";

/**
 * Cloudflare Web Analytics (RUM) numbers for /admin, from the GraphQL
 * Analytics API (mirrors eddyhdzg's apps/web/src/server/admin/
 * cloudflare-analytics.ts). Filtered to this site's tag, bots out, /admin
 * out. Token: CF_ANALYTICS_API_TOKEN (Account Analytics Read); without it
 * the result is "not-configured" and the API is never called, which is not
 * an error (/admin says the token is missing).
 *
 * Cached 5 minutes per range in the colo's Cache API (the API is rate
 * limited). The Cache API only stores on a custom domain, so on workers.dev
 * every load asks the API until the domain moves (M4).
 */
const GRAPHQL = "https://api.cloudflare.com/client/v4/graphql";
const ACCOUNT_ID = "109e7b284e1891b3a16c1a649f5f3143";
// The Web Analytics site of leanmethodsmx.eddyhdzg.workers.dev (public).
const SITE_TAG = "a7585312fa9049359238dfbe3bf27f40";
// Referrers from these are our own navigation, not traffic sources.
const OWN_HOSTS = ["leanmethodsmx.eddyhdzg.workers.dev"];
const TIMEOUT_MS = 15_000;
const TTL_S = 300;
const TOP = 10;
const CACHE_VERSION = 1;

const RowSchema = z.object({ key: z.string(), value: z.number() });

/** What /admin gets when the numbers came back. Also checks a cache hit. */
const AnalyticsSchema = z.object({
  status: z.literal("ok"),
  unit: z.enum(["hour", "day"]),
  series: z.array(
    z.object({ bucket: z.string(), pageViews: z.number(), visits: z.number() })
  ),
  visits: z.number(),
  pageViews: z.number(),
  pages: z.array(RowSchema),
  referrers: z.array(RowSchema),
  countries: z.array(RowSchema),
  devices: z.array(RowSchema),
  fetchedAt: z.string(),
});

type Row = z.infer<typeof RowSchema>;

type Analytics = z.infer<typeof AnalyticsSchema>;

/** One chart bar: an hour or a day. */
export type Bucket = Analytics["series"][number];

export type CloudflareAnalytics =
  | { status: "not-configured" }
  | { status: "error"; message: string }
  | Analytics;

function query(unit: Granularity): string {
  const bucket = unit === "hour" ? "datetimeHour" : "date";
  const where = `datetime_geq: $from, datetime_lt: $to, siteTag: $site, bot: 0, requestPath_notlike: "/admin%"`;
  const notOwn = JSON.stringify(["", ...OWN_HOSTS]);
  return `query($account: String!, $site: String!, $from: Time!, $to: Time!) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      series: rumPageloadEventsAdaptiveGroups(limit: 1000, orderBy: [${bucket}_ASC], filter: { ${where} }) {
        count sum { visits } dimensions { bucket: ${bucket} }
      }
      pages: rumPageloadEventsAdaptiveGroups(limit: ${TOP}, orderBy: [count_DESC], filter: { ${where} }) {
        count dimensions { key: requestPath }
      }
      referrers: rumPageloadEventsAdaptiveGroups(limit: ${TOP}, orderBy: [sum_visits_DESC], filter: { ${where}, refererHost_notin: ${notOwn} }) {
        sum { visits } dimensions { key: refererHost }
      }
      countries: rumPageloadEventsAdaptiveGroups(limit: ${TOP}, orderBy: [count_DESC], filter: { ${where} }) {
        count dimensions { key: countryName }
      }
      devices: rumPageloadEventsAdaptiveGroups(limit: ${TOP}, orderBy: [count_DESC], filter: { ${where} }) {
        count dimensions { key: deviceType }
      }
    }
  }
}`;
}

const Key = z.object({ key: z.string().nullable() });
const Counted = z.object({ count: z.number(), dimensions: Key });

const AccountSchema = z.object({
  series: z.array(
    z.object({
      count: z.number(),
      sum: z.object({ visits: z.number() }),
      dimensions: z.object({ bucket: z.string() }),
    })
  ),
  pages: z.array(Counted),
  referrers: z.array(
    z.object({ sum: z.object({ visits: z.number() }), dimensions: Key })
  ),
  countries: z.array(Counted),
  devices: z.array(Counted),
});

const ResponseSchema = z.object({
  data: z
    .object({
      viewer: z.object({ accounts: z.array(AccountSchema) }),
    })
    .nullish(),
  errors: z.array(z.object({ message: z.string() })).nullish(),
});

type Account = z.infer<typeof AccountSchema>;

const counted = (groups: z.infer<typeof Counted>[]): Row[] =>
  groups.flatMap(({ count, dimensions }) =>
    dimensions.key ? [{ key: dimensions.key, value: count }] : []
  );

function shape(account: Account, range: Range, now: Date): Analytics {
  const unit = granularity(range);
  const byBucket = new Map(
    account.series.map((group) => [
      // Hours come back as instants; key them like rangeBuckets does.
      unit === "hour"
        ? bucketKey(new Date(group.dimensions.bucket), unit)
        : group.dimensions.bucket,
      { pageViews: group.count, visits: group.sum.visits },
    ])
  );
  const series = rangeBuckets(range, now).map((bucket) => ({
    bucket,
    pageViews: byBucket.get(bucket)?.pageViews ?? 0,
    visits: byBucket.get(bucket)?.visits ?? 0,
  }));
  return {
    status: "ok",
    unit,
    series,
    visits: series.reduce((total, point) => total + point.visits, 0),
    pageViews: series.reduce((total, point) => total + point.pageViews, 0),
    pages: counted(account.pages),
    referrers: account.referrers.flatMap(({ sum, dimensions }) =>
      dimensions.key ? [{ key: dimensions.key, value: sum.visits }] : []
    ),
    countries: counted(account.countries),
    devices: counted(account.devices),
    fetchedAt: now.toISOString(),
  };
}

async function fetchAnalytics(
  token: string,
  range: Range,
  now: Date
): Promise<CloudflareAnalytics> {
  const { from, to } = rangeWindow(range, now);
  const res = await fetch(GRAPHQL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      query: query(granularity(range)),
      variables: { account: ACCOUNT_ID, site: SITE_TAG, from, to },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    return { status: "error", message: `Cloudflare API ${res.status}` };
  }
  const body = ResponseSchema.safeParse(await res.json());
  if (!body.success) {
    return { status: "error", message: "unexpected GraphQL response" };
  }
  const account = body.data.data?.viewer.accounts[0];
  const failure = body.data.errors?.[0]?.message;
  if (failure || !account) {
    return { status: "error", message: failure ?? "no analytics returned" };
  }
  return shape(account, range, now);
}

const cacheKey = (range: Range) =>
  new Request(
    `https://admin-cache.invalid/cloudflare-analytics/v${CACHE_VERSION}/${range}`
  );

export async function cloudflareAnalytics(
  token: string | undefined,
  range: Range,
  now: Date = new Date()
): Promise<CloudflareAnalytics> {
  if (!token) {
    return { status: "not-configured" };
  }
  const cache = await caches.open("admin-analytics");
  const hit = await cache.match(cacheKey(range));
  const cached = hit ? AnalyticsSchema.safeParse(await hit.json()) : null;
  if (cached?.success) {
    return cached.data;
  }
  try {
    const value = await fetchAnalytics(token, range, now);
    if (value.status === "ok") {
      await cache.put(
        cacheKey(range),
        Response.json(value, {
          headers: { "cache-control": `max-age=${TTL_S}` },
        })
      );
    }
    return value;
  } catch (error) {
    return { status: "error", message: String(error) };
  }
}
