import type { Range } from "@/lib/admin-range";
import { rangeWindow } from "@/lib/admin-range";
import type { ServerEnv } from "../env";
import { cloudflareAnalytics } from "./cloudflare-analytics";
import { contentLinks } from "./content-sources";
import { countLeads, recentLeads } from "./leads";
import { uniqueVisitors } from "./pageview-stats";
import { requireAdmin } from "./require-admin";

/**
 * What the /admin cards show for a range. Every number is null when its
 * source cannot answer yet (no token, no table), never a crash.
 */
export async function adminStats(
  env: ServerEnv,
  headers: Headers,
  range: Range,
  now: Date = new Date()
) {
  await requireAdmin(headers, env);
  const { from } = rangeWindow(range, now);
  const [cloudflare, visitors, leads] = await Promise.all([
    cloudflareAnalytics(env.CF_ANALYTICS_API_TOKEN, range, now),
    // Null until the release migrates `pageviews` into the shared D1.
    uniqueVisitors(env.DB, from).catch(() => null),
    countLeads(env.DB, from),
  ]);
  return { range, cloudflare, visitors, leads };
}

/** What does not depend on the range: the latest leads and the content
 * links. */
export async function adminOverview(env: ServerEnv, headers: Headers) {
  await requireAdmin(headers, env);
  return { leads: await recentLeads(env.DB), content: contentLinks() };
}
