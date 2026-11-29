import { bindings, defineConfig } from "cf/config";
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

/** Email Sending: the binding exists only when CF_SEND_EMAIL=1. */
const EMAIL = flags.CF_SEND_EMAIL
  ? {
      EMAIL: bindings.sendEmail({
        // leads@ for lead alerts (brief 04), noreply@ for magic links (05).
        allowedSenderAddresses: ["leads@eddyhdzg.com", "noreply@eddyhdzg.com"],
      }),
    }
  : NONE;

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
      // The newest date the bundled workerd supports.
      compatibilityDate: "2026-11-23",
      compatibilityFlags: ["nodejs_compat"],
      // Declare no `exports.default` here: @cloudflare/vite-plugin 2.0.0-rc.5
      // then breaks `pnpm dev` (eddyhdzg carries a patch for it).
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
      env: {
        DEPLOY_ENV: bindings.text(preview ? "preview" : "production"),
        ASSETS: bindings.assets(),
        DB: bindings.d1({
          name: "leanmethodsmx",
          id: "588df4bb-5601-4580-9945-24190dc24e39",
        }),
        // The deployed version, reported by /api/health for the smoke.
        CF_VERSION_METADATA: bindings.versionMetadata(),
        ...EMAIL,
        // A preview never gets the real lead inboxes, only
        // LEAD_TEST_RECIPIENT (leadMailVars in src/lib/build-env.ts).
        ...leadInboxes(preview),
        // Secrets are production only (see above).
        ...(preview ? NONE : TURNSTILE),
      },
    },
  };
});
