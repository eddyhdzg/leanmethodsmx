import { z } from "zod";

/**
 * The leads /admin shows. Brief 04 owns the `leads` table: until it merges
 * there is no table, and both reads answer null ("no disponible"), never an
 * error. Plain SQL on purpose, since the Drizzle table arrives with 04.
 *
 * Both read `ts` (ISO-8601, like `pageviews.ts`) by range or order, so they
 * rely on brief 04 indexing it.
 */
const LeadSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  ts: z.string(),
  name: z.string(),
  email: z.string(),
  program: z.string().nullable(),
  notified: z.union([z.number(), z.boolean()]).transform(Boolean),
});

export type Lead = z.infer<typeof LeadSchema>;

const RECENT = 20;

export async function recentLeads(d1: D1Database): Promise<Lead[] | null> {
  try {
    const { results } = await d1
      .prepare(
        "SELECT id, ts, name, email, program, notified FROM leads ORDER BY ts DESC LIMIT ?"
      )
      .bind(RECENT)
      .all();
    return z.array(LeadSchema).parse(results);
  } catch (error) {
    console.warn("leads unavailable", String(error));
    return null;
  }
}

export async function countLeads(
  d1: D1Database,
  since: string
): Promise<number | null> {
  try {
    const { results } = await d1
      .prepare("SELECT count(*) AS n FROM leads WHERE ts >= ?")
      .bind(since)
      .all();
    return z.tuple([z.object({ n: z.number() })]).parse(results)[0].n;
  } catch {
    return null;
  }
}
