import { bindings, defineConfig, triggers } from "cf/config";
import { leadMailVars, parseBuildEnv } from "./src/lib/build-env.ts";
import { OBSERVABILITY } from "./src/lib/observability.ts";
import { workerFirstPaths } from "./src/lib/redirects.ts";
// The module itself, not a path, so `cf workers types` knows its exports. The
// loader turns this into the path; the Worker's code does not run here.
import * as entrypoint from "./src/server" with { type: "cf-worker" };

/**
 * The Worker, for the `cf` CLI. The source of truth for every binding, flag
 * and declared secret name.
 *
 * ONE DATABASE: production and every PR preview bind the same D1. A preview
 * is a new URL, never a new database. Local dev and tests use a local D1
 * (no `dev.remote`), so nothing on a laptop writes to it.
 *
 * A PR preview is the same build with PR_NUMBER set (pr-preview.yml): it is
 * named `leanmethodsmx-pr-<n>`, runs as DEPLOY_ENV=preview and declares no
 * secrets, so its first deploy is never refused for a missing one.
 *
 * The account is pinned. Without it the CLI deploys to whatever account the
 * ambient credential belongs to.
 *
 * Every binding names its resource (the D1 `id`): `cf workers versions
 * create` always auto-provisions what a binding leaves unnamed, and only
 * `cf deploy` can turn that off (`--no-provision`).
 *
 * Only production runs the cron (brief 04's lead retry). A preview shares
 * production's D1, so a schedule there would be another writer running
 * whatever its branch contains.
 */
const ACCOUNT_ID = "109e7b284e1891b3a16c1a649f5f3143";

// The same validated flags vite.config.ts reads (src/lib/build-env.ts).
const flags = parseBuildEnv(process.env);

// A plain empty record, so an off flag adds nothing to the Env type.
const NONE: Record<never, never> = {};

/** Turnstile: the secret is declared only when the site key is set. */
const TURNSTILE = flags.VITE_TURNSTILE_SITE_KEY
  ? { TURNSTILE_SECRET_KEY: bindings.secret() }
  : NONE;

/**
 * /admin (brief 05): the Better Auth key, the allowlist (comma-separated
 * addresses, a secret so no address is ever in this public repo or a build
 * log) and the Analytics Read token. Declared, so a release refuses to
 * upload without them.
 */
const ADMIN_SECRETS = {
  BETTER_AUTH_SECRET: bindings.secret(),
  ADMIN_EMAILS: bindings.secret(),
  CF_ANALYTICS_API_TOKEN: bindings.secret(),
};

/** Email Sending: the binding exists only when CF_SEND_EMAIL=1. */
const EMAIL = flags.CF_SEND_EMAIL
  ? {
      EMAIL: bindings.sendEmail({
        // leads@ for lead alerts (brief 04), noreply@ for magic links (05).
        allowedSenderAddresses: ["leads@eddyhdzg.com", "noreply@eddyhdzg.com"],
      }),
    }
  : NONE;

/**
 * /admin's Cloudflare Analytics cache (src/server/admin/
 * cloudflare-analytics.ts). The binding exists only when ADMIN_CACHE_KV_ID
 * names a namespace, so no deploy ever auto-provisions one.
 */
const ADMIN_CACHE = flags.ADMIN_CACHE_KV_ID
  ? { ADMIN_CACHE: bindings.kv({ id: flags.ADMIN_CACHE_KV_ID }) }
  : NONE;

/**
 * /api/lead's first gate (src/server/rate-limit.ts). A namespace id is unique
 * across the ACCOUNT, not the Worker, so these are picked to collide with
 * nothing: 74012 here, 74011 for auth, 5002 for pageviews (eddyhdzg holds 1
 * and 2; 1001 is the docs' example). The binding is approximate and counts a
 * minute at most (period 10 or 60); the strict 5 per 10 minutes is a D1 count
 * behind it.
 */
const LEAD_RATE_LIMITER = bindings.rateLimit({
  namespace: "74012",
  simple: { limit: 5, period: 60 },
});

/** Every 15 minutes: retries unsent leads, sweeps ended rate-limit windows. */
const LEAD_RETRY = triggers.scheduled({ schedule: "*/15 * * * *" });

/** Each lead inbox that has a value, as a text binding. */
function leadInboxes(preview: boolean) {
  const vars = leadMailVars(flags, preview);
  return {
    ...(vars.LEAD_RECIPIENT
      ? { LEAD_RECIPIENT: bindings.text(vars.LEAD_RECIPIENT) }
      : NONE),
    ...(vars.LEAD_BCC ? { LEAD_BCC: bindings.text(vars.LEAD_BCC) } : NONE),
    ...(vars.LEAD_TEST_RECIPIENT
      ? { LEAD_TEST_RECIPIENT: bindings.text(vars.LEAD_TEST_RECIPIENT) }
      : NONE),
  };
}

export default defineConfig((ctx) => {
  const pr = flags.PR_NUMBER;
  const preview = ctx.isPreview || pr !== null;

  return {
    accountId: ACCOUNT_ID,
    worker: {
      name: pr ? `leanmethodsmx-pr-${pr}` : "leanmethodsmx",
      // A date the bundled workerd supports. A newer one changes runtime
      // behavior, so it moves in a change of its own.
      compatibilityDate: "2026-11-23",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint,
      // Both on until the domain moves (M4): production lives at
      // leanmethodsmx.eddyhdzg.workers.dev, previews at
      // leanmethodsmx-pr-<n>.eddyhdzg.workers.dev. No routes, no custom
      // domain.
      workersDev: true,
      previewUrls: true,
      placement: { mode: "smart" },
      // Every request logged, 10% traced, Issues off. Never drop it: a
      // deploy without the block turns observability off. Releases re-apply
      // it (src/lib/observability.ts).
      observability: OBSERVABILITY,
      // Static files answer first, except these: the old WordPress URLs,
      // which the Worker 301s, and `/` for the old `/?sitemap.xml`
      // (src/lib/redirects.ts). The Worker serves `/` itself from ASSETS.
      assets: { runWorkerFirst: workerFirstPaths() },
      triggers: preview ? [] : [LEAD_RETRY],
      env: {
        DEPLOY_ENV: bindings.text(preview ? "preview" : "production"),
        ASSETS: bindings.assets(),
        DB: bindings.d1({
          name: "leanmethodsmx",
          id: "588df4bb-5601-4580-9945-24190dc24e39",
        }),
        // The deployed version, reported by /api/health for the smoke.
        CF_VERSION_METADATA: bindings.versionMetadata(),
        LEAD_RATE_LIMITER,
        // Magic-link sign-in and redeem: the cheap first gate, checked before
        // anything else (src/server/rate-limit.ts). Counted per Cloudflare
        // location and approximately, so a burst can pass it; the strict 10
        // a minute per address is a D1 count behind it. Namespaces are
        // account-wide, and eddyhdzg already holds 1 and 2.
        AUTH_RATE_LIMITER: bindings.rateLimit({
          // 74011, not 5001: QA asked for ids no other Worker could share.
          namespace: "74011",
          simple: { limit: 10, period: 60 },
        }),
        // Pageview rows: 60 a minute per IP, so a loop cannot fill the
        // shared D1 (src/server/pageview.ts).
        PAGEVIEW_RATE_LIMITER: bindings.rateLimit({
          namespace: "5002",
          simple: { limit: 60, period: 60 },
        }),
        ...EMAIL,
        // A preview never gets the real lead inboxes, only
        // LEAD_TEST_RECIPIENT (leadMailVars in src/lib/build-env.ts).
        ...leadInboxes(preview),
        // Secrets are production only (see above). So is the KV cache: a
        // preview must not write what production's /admin reads.
        ...(preview
          ? NONE
          : { ...TURNSTILE, ...ADMIN_SECRETS, ...ADMIN_CACHE }),
      },
    },
  };
});
