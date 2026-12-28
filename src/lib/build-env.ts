import { z } from "zod";
import { ContactSchema } from "../content/schema.ts";

/**
 * Build-time flags and values, read by vite.config.ts and cloudflare.config.ts
 * from the process env (`.env.local` locally, repository variables in CI).
 * Parsed with Zod so a typo such as `FEATURE_EN=yes` or a malformed address
 * fails the build instead of quietly changing what ships.
 */
const flag = z
  .enum(["", "0", "1", "false", "true"])
  .default("")
  .transform((value) => value === "1" || value === "true");

/** An unset repository variable arrives as "": that is `null`, not an error. */
const optional = <T extends z.ZodType<string, string>>(schema: T) =>
  z
    .string()
    .trim()
    .pipe(z.union([z.literal(""), schema]))
    .default("")
    .transform((value) => value || null);

/** JSON in an env var: unset is `null`, malformed JSON fails the build. */
const json = z
  .string()
  .trim()
  .default("")
  .transform((value, ctx): unknown => {
    if (!value) {
      return null;
    }
    try {
      return JSON.parse(value);
    } catch {
      ctx.addIssue("must be JSON");
      return z.NEVER;
    }
  });

const BuildEnvSchema = z.object({
  /** English routes, switch and sitemap entries (M3). */
  FEATURE_EN: flag,
  /** Cloudflare Email Sending binding `EMAIL` (`1`). */
  CF_SEND_EMAIL: flag,
  /** Public Turnstile site key. Set, it also declares TURNSTILE_SECRET_KEY. */
  VITE_TURNSTILE_SITE_KEY: optional(z.string()),
  /** Set by pr-preview.yml: the build becomes `leanmethodsmx-pr-<n>`. */
  PR_NUMBER: optional(
    z.string().regex(/^[1-9]\d*$/u, "PR_NUMBER must be a pull request number")
  ),
  /** Where production sends each lead (brief 04). Never given to a preview. */
  LEAD_RECIPIENT: optional(z.email()),
  /** Production's backup copy of each lead. Never given to a preview. */
  LEAD_BCC: optional(z.email()),
  /** The only inbox a preview may send leads to. Unset, previews only log. */
  LEAD_TEST_RECIPIENT: optional(z.email()),
  /** Public contact details (ContactSchema) as JSON. Repository variable only. */
  PUBLIC_CONTACT: json.pipe(ContactSchema.nullable()),
  /** Cloudflare Web Analytics beacon token, public (brief 05). */
  CF_WEB_ANALYTICS_TOKEN: optional(
    z.string().regex(/^[0-9a-f]{32}$/u, "CF_WEB_ANALYTICS_TOKEN is 32 hex")
  ),
  /** KV namespace id behind /admin's Cloudflare numbers. Unset, no cache. */
  ADMIN_CACHE_KV_ID: optional(
    z.string().regex(/^[0-9a-f]{32}$/u, "ADMIN_CACHE_KV_ID is 32 hex")
  ),
});

export type BuildEnv = z.infer<typeof BuildEnvSchema>;

export function parseBuildEnv(
  source: Record<string, string | undefined>
): BuildEnv {
  return BuildEnvSchema.parse(source);
}

export interface LeadMailVars {
  LEAD_BCC: string | null;
  LEAD_RECIPIENT: string | null;
  LEAD_TEST_RECIPIENT: string | null;
}

/**
 * The Web Analytics token a build puts in its pages. Production only: a
 * preview's visits would land in production's numbers.
 */
export function webAnalyticsToken(env: BuildEnv): string | null {
  return env.PR_NUMBER ? null : env.CF_WEB_ANALYTICS_TOKEN;
}

/** Cloudflare's always-pass Turnstile test site key, a public value. */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

/**
 * The Turnstile widget key a build ships. Every preview gets the test key
 * (its Worker verifies with the test secret, src/server/turnstile.ts), so QA
 * can send a lead there; production gets its real key, or none.
 */
export function turnstileSiteKey(env: BuildEnv): string | null {
  return env.PR_NUMBER ? TURNSTILE_TEST_SITE_KEY : env.VITE_TURNSTILE_SITE_KEY;
}

/**
 * The lead inboxes a Worker build is given. Production gets the real ones; a
 * preview gets only LEAD_TEST_RECIPIENT, so no preview code can ever mail the
 * real inboxes, whatever it does at runtime (`src/server/lead-mail.ts` is the
 * second guard).
 */
export function leadMailVars(env: BuildEnv, preview: boolean): LeadMailVars {
  if (preview) {
    return {
      LEAD_RECIPIENT: null,
      LEAD_BCC: null,
      LEAD_TEST_RECIPIENT: env.LEAD_TEST_RECIPIENT,
    };
  }
  return {
    LEAD_RECIPIENT: env.LEAD_RECIPIENT,
    LEAD_BCC: env.LEAD_BCC,
    LEAD_TEST_RECIPIENT: null,
  };
}

/** Production's origin until the domain moves (M4: https://leanmethods.com.mx). */
export const PRODUCTION_URL = "https://leanmethodsmx.eddyhdzg.workers.dev";

/** What a build knows about the site it serves (vite.config.ts `__SITE__`). */
export interface Site {
  /** Off on PR previews: noindex header and meta, disallow-all robots.txt. */
  indexable: boolean;
  /** Origin of every canonical, og:url, sitemap and llms.txt link. No slash. */
  url: string;
}

/**
 * A preview build points at its own host, so its links, OG images and `.md`
 * twins resolve on the preview, and it asks not to be indexed.
 */
export function siteFor(env: BuildEnv): Site {
  if (env.PR_NUMBER) {
    return {
      url: `https://leanmethodsmx-pr-${env.PR_NUMBER}.eddyhdzg.workers.dev`,
      indexable: false,
    };
  }
  return { url: PRODUCTION_URL, indexable: true };
}
