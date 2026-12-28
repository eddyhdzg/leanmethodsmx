import { z } from "zod";

/**
 * The Worker's runtime env, validated. The generated `Env` type is static (it
 * reads cloudflare.config.ts's type, not the flags), so a binding behind a flag
 * (EMAIL, TURNSTILE_SECRET_KEY, the lead inboxes, the admin secrets,
 * ADMIN_CACHE) is missing from it. This schema types those as optional and checks the values at
 * runtime.
 */
function isD1(value: unknown): value is D1Database {
  return (
    typeof value === "object" &&
    value !== null &&
    "prepare" in value &&
    typeof value.prepare === "function"
  );
}

function isSendEmail(value: unknown): value is SendEmail {
  return (
    typeof value === "object" &&
    value !== null &&
    "send" in value &&
    typeof value.send === "function"
  );
}

function isRateLimit(value: unknown): value is RateLimit {
  return (
    typeof value === "object" &&
    value !== null &&
    "limit" in value &&
    typeof value.limit === "function"
  );
}

function isKv(value: unknown): value is KVNamespace {
  return (
    typeof value === "object" &&
    value !== null &&
    "get" in value &&
    typeof value.get === "function" &&
    "put" in value &&
    typeof value.put === "function"
  );
}

const ServerEnvSchema = z.object({
  DEPLOY_ENV: z.enum(["production", "preview"]),
  DB: z.custom<D1Database>(isD1, "DB must be a D1 binding"),
  CF_VERSION_METADATA: z
    .object({ id: z.string(), tag: z.string() })
    .partial()
    .optional(),
  // /api/lead's first check, 5 a minute per address (src/server/leads.ts).
  // cloudflare.config.ts always binds it. Optional like the others so a
  // hand-built env parses; without it production answers 503, not unlimited.
  LEAD_RATE_LIMITER: z
    .custom<RateLimit>(isRateLimit, "LEAD_RATE_LIMITER must be a rate limit")
    .optional(),
  TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
  // Cloudflare Email Sending, only with CF_SEND_EMAIL=1.
  EMAIL: z
    .custom<SendEmail>(isSendEmail, "EMAIL must be a send_email binding")
    .optional(),
  // Lead inboxes: production only (src/server/lead-mail.ts).
  LEAD_RECIPIENT: z.email().optional(),
  LEAD_BCC: z.email().optional(),
  // The only inbox a preview may mail.
  LEAD_TEST_RECIPIENT: z.email().optional(),
  // /admin (brief 05). Secrets, so a preview has them only once CI PUTs
  // them; without one the feature reads as off, never as a crash.
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  // Comma-separated addresses. Only src/lib/roles.ts reads it.
  ADMIN_EMAILS: z.string().optional(),
  CF_ANALYTICS_API_TOKEN: z.string().min(1).optional(),
  // Production only, with ADMIN_CACHE_KV_ID: /admin's Cloudflare Analytics
  // (src/server/admin/cloudflare-analytics.ts). Without it, no cache.
  ADMIN_CACHE: z
    .custom<KVNamespace>(isKv, "ADMIN_CACHE must be a KV binding")
    .optional(),
  // Sign-in and redeem's cheap first gate; the strict 10 a minute is a D1
  // count behind it. Optional so the env still parses; production refuses
  // both without it (src/server/rate-limit.ts).
  AUTH_RATE_LIMITER: z
    .custom<RateLimit>(isRateLimit, "AUTH_RATE_LIMITER must be a rate limit")
    .optional(),
  // Pageview rows, 60 a minute per IP (src/server/pageview.ts).
  PAGEVIEW_RATE_LIMITER: z
    .custom<RateLimit>(
      isRateLimit,
      "PAGEVIEW_RATE_LIMITER must be a rate limit"
    )
    .optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function parseServerEnv(source: unknown): ServerEnv {
  return ServerEnvSchema.parse(source);
}

/** The same check, as a result: a caller that must answer anyway. */
export function safeParseServerEnv(source: unknown) {
  return ServerEnvSchema.safeParse(source);
}
