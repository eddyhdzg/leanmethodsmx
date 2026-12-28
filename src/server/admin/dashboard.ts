import type { Range } from "@/lib/admin-range";
import { rangeWindow } from "@/lib/admin-range";
import type { ServerEnv } from "../env";
import { cloudflareAnalytics } from "./cloudflare-analytics";
import { contentLinks } from "./content-sources";
import { countLeads, recentLeads } from "./leads";
import { pageviewCounts } from "./pageview-stats";
import { requireAdmin } from "./require-admin";

/**
 * The /admin cards for a range, all from this site's D1 over one window:
 * page views and unique visitors without the team's own, and leads. Never
 * waits on Cloudflare, so the cards show while its API is still answering.
 * A count is null when D1 cannot answer it yet, never a crash.
 */
export async function adminCounts(
  env: ServerEnv,
  headers: Headers,
  range: Range,
  now: Date = new Date()
) {
  await requireAdmin(headers, env);
  const { from } = rangeWindow(range, now);
  const [traffic, leads] = await Promise.all([
    // Null until the release migrates `pageviews` into the shared D1.
    pageviewCounts(env.DB, from).catch(() => null),
    countLeads(env.DB, from),
  ]);
  return {
    range,
    views: traffic?.views ?? null,
    visitors: traffic?.visitors ?? null,
    leads,
  };
}

/** Cloudflare Web Analytics for a range (the chart and the top lists): the
 * slow part, a GraphQL call that /admin loads on its own. */
export async function adminTraffic(
  env: ServerEnv,
  headers: Headers,
  range: Range,
  now: Date = new Date()
) {
  await requireAdmin(headers, env);
  return await cloudflareAnalytics(
    env.CF_ANALYTICS_API_TOKEN,
    env.ADMIN_CACHE,
    range,
    now
  );
}

/** What does not depend on the range: the latest leads and the content
 * links. */
export async function adminOverview(env: ServerEnv, headers: Headers) {
  await requireAdmin(headers, env);
  return { leads: await recentLeads(env.DB), content: contentLinks() };
}
