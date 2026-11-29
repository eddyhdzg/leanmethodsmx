import { and, count, countDistinct, eq, gte } from "drizzle-orm";
import { getDb } from "../db";
import { pageviews } from "../schema";

/**
 * First-party page views and unique visitors since `since` (ISO-8601),
 * without the owners' own views. One read over the same rows, so visitors
 * never outnumber views. A `ts` range read, so `pageviews_by_ts` serves it.
 */
export async function pageviewCounts(
  d1: D1Database,
  since: string
): Promise<{ views: number; visitors: number }> {
  const [row] = await getDb(d1)
    .select({ views: count(), visitors: countDistinct(pageviews.visitor) })
    .from(pageviews)
    .where(and(gte(pageviews.ts, since), eq(pageviews.isOwner, false)));
  return { views: row?.views ?? 0, visitors: row?.visitors ?? 0 };
}
