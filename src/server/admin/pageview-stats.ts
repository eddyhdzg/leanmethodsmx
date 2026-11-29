import { and, countDistinct, eq, gte } from "drizzle-orm";
import { getDb } from "../db";
import { pageviews } from "../schema";

/**
 * Unique first-party visitors since `since` (ISO-8601), without the owners'
 * own views. A `ts` range read, so `pageviews_by_ts` serves it.
 */
export async function uniqueVisitors(
  d1: D1Database,
  since: string
): Promise<number> {
  const [row] = await getDb(d1)
    .select({ visitors: countDistinct(pageviews.visitor) })
    .from(pageviews)
    .where(and(gte(pageviews.ts, since), eq(pageviews.isOwner, false)));
  return row?.visitors ?? 0;
}
