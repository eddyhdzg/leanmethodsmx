import { z } from "zod";

/**
 * The leads /admin shows, from brief 04's `leads` table (src/server/schema.ts).
 * Production rows only: every PR preview writes its test leads to the same
 * D1, marked `deploy_env = 'preview'`. A read that fails answers null ("no
 * disponible"), never an error.
 *
 * Both read `ts` (ISO-8601, like `pageviews.ts`) by order or range through
 * the `leads_by_ts` index; `deploy_env` is checked on the rows it returns.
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
        "SELECT id, ts, name, email, program, notified FROM leads WHERE deploy_env = 'production' ORDER BY ts DESC LIMIT ?"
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
      .prepare(
        "SELECT count(*) AS n FROM leads WHERE ts >= ? AND deploy_env = 'production'"
      )
      .bind(since)
      .all();
    return z.tuple([z.object({ n: z.number() })]).parse(results)[0].n;
  } catch {
    return null;
  }
}
