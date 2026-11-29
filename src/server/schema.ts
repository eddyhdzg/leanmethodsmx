import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The D1 schema, in Drizzle. `pnpm db:generate` turns changes here into a
 * migration in migrations/. Brief 05 adds the Better Auth tables and
 * `pageviews`.
 *
 * Same conventions as eddyhdzg: ids are uuid TEXT, timestamps are ISO-8601
 * TEXT in UTC (`toISOString()`), so text order is time order.
 */

/**
 * One row per inquiry from the lead form (brief 04). It is written before the
 * email goes out, so a failed send never loses a lead: `notified` stays false
 * and the production cron retries it (src/server/leads.ts). `attempts`
 * counts every send tried, the first one included.
 *
 * `deploy_env` is where the lead came from. Production and every PR preview
 * share this database, and the cron retries production rows only, so a
 * preview's test lead can never reach the real inbox. `ip_hash` is a SHA-256
 * of the sender's address (never the address itself) for the 10-minute
 * per-address limit.
 */
export const leads = sqliteTable(
  "leads",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ts: text("ts")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone"),
    company: text("company"),
    role: text("role"),
    city: text("city"),
    program: text("program").notNull(),
    message: text("message"),
    /** The absolute URL of the page the form was sent from. */
    page: text("page").notNull(),
    locale: text("locale").notNull(),
    country: text("country"),
    deployEnv: text("deploy_env").notNull(),
    ipHash: text("ip_hash"),
    notified: integer("notified", { mode: "boolean" }).notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [
    // The cron: unsent production rows with attempts left.
    index("leads_pending").on(t.deployEnv, t.notified, t.attempts),
    // The 10-minute window: one address's recent leads.
    index("leads_by_ip").on(t.ipHash, t.ts),
    // /admin (brief 05): leads newest first, and counts per time range.
    index("leads_by_ts").on(t.ts),
  ]
);

export type Lead = typeof leads.$inferSelect;
