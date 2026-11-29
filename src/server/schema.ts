import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The D1 schema, in Drizzle. `pnpm db:generate` turns changes here into a
 * migration in migrations/.
 *
 * Every query gets an index (D1 bills rows scanned), and the index lives next
 * to the table it serves.
 */

// Better Auth (brief 05, src/server/auth.ts). The property keys are Better
// Auth's field names, so its Drizzle adapter maps them as they are; the
// columns are snake_case. The indexes are the ones Better Auth marks: every
// lookup it makes besides the primary and unique keys.
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" }).notNull();
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" }).notNull();

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .notNull()
    .default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_by_user_id").on(t.userId)]
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp_ms",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp_ms",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_by_user_id").on(t.userId)]
);

// A row per magic link asked for. Every redeem looks it up by identifier.
export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_by_identifier").on(t.identifier)]
);

/**
 * First-party page views (POST /api/pv, src/server/pageview.ts), so /admin
 * can count unique visitors without the owners' own visits. `visitor` is a
 * truncated SHA-256 of the `pv_vid` cookie, never the cookie itself. `ts` is
 * ISO-8601 in UTC, so text order is time order. Every stat reads a `ts`
 * range, hence the one index.
 */
export const pageviews = sqliteTable(
  "pageviews",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    ts: text("ts")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    path: text("path").notNull(),
    locale: text("locale").notNull(),
    referrer: text("referrer"),
    country: text("country"),
    visitor: text("visitor").notNull(),
    isOwner: integer("is_owner", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [index("pageviews_by_ts").on(t.ts)]
);

/**
 * One row per inquiry from the lead form (brief 04, src/server/leads.ts). It
 * is written while the email goes out, and either one keeps the lead: a
 * failed send leaves `notified` false and the production cron retries it.
 * `attempts` counts every send tried, the first one included. `ts` is
 * ISO-8601 in UTC, like `pageviews.ts`.
 *
 * `deploy_env` is where the lead came from. Production and every PR preview
 * share this database, and the cron retries production rows only, so a
 * preview's test lead can never reach the real inbox (and /admin counts
 * production rows only). Nothing here records the sender's address: the
 * rate limits keep their own short-lived rows (`rate_limits`).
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
    notified: integer("notified", { mode: "boolean" }).notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [
    // The cron: unsent production rows with attempts left.
    index("leads_pending").on(t.deployEnv, t.notified, t.attempts),
    // /admin (brief 05): leads newest first, and counts per time range.
    index("leads_by_ts").on(t.ts),
  ]
);

export type Lead = typeof leads.$inferSelect;

/**
 * The strict counter behind `limitFirst` (src/server/rate-limit.ts): one row
 * per route, hashed address and fixed window (`key`), counted up atomically.
 * `expires_at` is when the window ends; the production cron deletes the rows
 * past it, hence its index. The upsert itself goes by primary key.
 */
export const rateLimits = sqliteTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("rate_limits_by_expiry").on(t.expiresAt)]
);
