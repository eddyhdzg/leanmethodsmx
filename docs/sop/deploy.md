# Deploy

One Worker, `leanmethodsmx`, on Eddy's personal Cloudflare account
(`109e7b284e1891b3a16c1a649f5f3143`, pinned in `cloudflare.config.ts`).
Everything deploys from GitHub Actions. Nothing deploys from a laptop, and no
laptop runs a remote D1 command.

| Where      | URL                                                  | Worker                 |
| ---------- | ---------------------------------------------------- | ---------------------- |
| Production | https://leanmethodsmx.eddyhdzg.workers.dev           | `leanmethodsmx`        |
| PR preview | `https://leanmethodsmx-pr-<n>.eddyhdzg.workers.dev`  | `leanmethodsmx-pr-<n>` |
| Local      | `pnpm dev`, or `pnpm build && pnpm preview`          | local workerd, local D1 |

## One-time setup

Repository settings, Secrets and variables, Actions. Without the first two
secrets, `pr-preview.yml` and `release.yml` end green with a notice and deploy
nothing. All are set except `GOOGLE_SERVICE_ACCOUNT_JSON` (checked Nov 29
2026), `FEATURE_EN` (checked Dec 1 2026), which no workflow reads
since M3 (below), and `ANTHROPIC_API_KEY` (new on Dec 14 2026). Production declares
`BETTER_AUTH_SECRET`, `ADMIN_EMAILS` and `CF_ANALYTICS_API_TOKEN`, so a
release refuses to upload until all three are set. The content sync opens
its pull requests with `GITHUB_TOKEN`, so it also needs Settings, Actions,
General, **Allow GitHub Actions to create and approve pull requests**
([`CONTRIBUTING.md`](../../CONTRIBUTING.md#setup)).

| Name                          | Kind     | What                                                                 | Read by |
| ----------------------------- | -------- | -------------------------------------------------------------------- | ------- |
| `CLOUDFLARE_API_TOKEN`        | secret   | Token for this account: Workers Scripts Edit, D1 Edit, Account Analytics Read | every deploy step |
| `CLOUDFLARE_ACCOUNT_ID`       | secret   | `109e7b284e1891b3a16c1a649f5f3143`                                    | every deploy step |
| `TURNSTILE_SECRET_KEY`        | secret   | The widget's secret, never in the repo                               | production Worker secret (previews use the test secret) |
| `BETTER_AUTH_SECRET`          | secret   | Magic-link sessions (brief 05)                                       | Worker secret |
| `CF_ANALYTICS_API_TOKEN`      | secret   | RUM numbers on /admin (brief 05)                                     | Worker secret |
| `ADMIN_EMAILS`                | secret   | Comma-separated addresses that may open /admin (brief 05). A secret, so no address is in the repo or a build log | Worker secret |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | secret   | Docs and Sheet sync ([`CONTRIBUTING.md`](../../CONTRIBUTING.md#setup)). Unset, the sync logs `skipped: no GOOGLE_SERVICE_ACCOUNT_JSON` and ends green | `sync-content.yml` |
| `ANTHROPIC_API_KEY`           | secret   | Anthropic API key for the "Claude review" check (`scripts/claude-review.sh`). Unset, the review logs that it skipped and ends green | `claude-review.yml` |
| `TURNSTILE_SITE_KEY`          | variable | `0x4AAAAAAGX6EDQCuHjMIuyA`, becomes `VITE_TURNSTILE_SITE_KEY`        | production builds (previews ship the test key) |
| `CF_SEND_EMAIL`               | variable | `1` adds the `EMAIL` binding                                         | builds |
| `LEAD_RECIPIENT`, `LEAD_BCC`  | variable | Production's lead inbox and its backup copy                          | production builds only |
| `LEAD_TEST_RECIPIENT`         | variable | The only inbox a preview may mail. Unset: previews only log leads    | preview builds only |
| `CF_WEB_ANALYTICS_TOKEN`      | variable | Web Analytics beacon token (brief 05), `d689373c557c4fa1958f3eaddde29620` | production builds only |
| `ADMIN_CACHE_KV_ID`           | variable | Id of the KV namespace that caches /admin's Cloudflare numbers ([toggles](#toggles)). Unset: no cache | production builds only |
| `FEATURE_EN`                  | variable | `true` (English is live, M3). No workflow reads it: `ci.yml`, `pr-preview.yml` and `release.yml` write `"true"` themselves, so a missing or cleared variable never ships the Spanish site alone, and it cannot turn English off ([toggles](#toggles)). Set, it records what ships | none |
| `PUBLIC_CONTACT`              | variable | The public contact block as JSON (`ContactSchema`: `email`, `telephone` as `+52-81-...`, `address` as a schema.org PostalAddress): the footer, `/contacto` and the Organization JSON-LD. Never in the repo; unset, they leave it out | builds, e2e |

The D1 database id is pinned in `cloudflare.config.ts` and `release.yml`, not
read from a variable, so nothing can point a migration at another database.

## Secrets

`scripts/push-secrets.mjs` holds the list of Worker secrets
(`TURNSTILE_SECRET_KEY`, `BETTER_AUTH_SECRET`, `CF_ANALYTICS_API_TOKEN`,
`ADMIN_EMAILS`) and
is the only path they take, in CI only:

- **Production**: the release writes them to a `--secrets-file` (mode 0600,
  removed after) and `cf deploy` or `cf workers versions create` uploads them
  WITH the version, before any traffic moves. The first deploy that declares a
  secret therefore already has it, and no 100% secret PUT bypasses the
  canary. Only the names `cloudflare.config.ts` declares are uploaded, so a
  brief that starts using one only declares it there.
- **Previews** declare none (a first deploy is never refused) and get every
  secret PUT right after each deploy, since a deploy drops undeclared ones.
  The one exception is `TURNSTILE_SECRET_KEY`: a preview verifies with
  Cloudflare's public test secret instead ([toggles](#toggles)).

Empty values are skipped. Nothing pushes secrets from a laptop.

## Previews

`pr-preview.yml`, on every push to a PR, and when the content sync
dispatches it for the pull request it opened with `GITHUB_TOKEN` (which
starts no `pull_request` run without an approval):

1. Builds with `PR_NUMBER` set, so `cloudflare.config.ts` names the Worker
   `leanmethodsmx-pr-<n>`, sets `DEPLOY_ENV=preview` and declares no secrets
   (a first deploy is never refused for a missing one).
2. `cf deploy --prebuilt --no-provision` (never creates a resource), then
   pushes the Worker secrets onto it ([Secrets](#secrets)).
3. Smokes it (`scripts/smoke.mjs`), runs Playwright + axe and Lighthouse
   (mobile, at least 95 in every category, Lighthouse's own `llms-txt` audit
   passing) against the preview URL: one page per public template, each of
   which the sitemap must list (`lighthouserc.mjs`), then the 404 and
   `/admin/entrar` in a second pass (`LHCI_NOINDEX=1`) that skips only the
   two SEO audits asking for an indexable 200 (`is-crawlable`,
   `http-status-code`). CI runs both passes on the local build too. The JS
   budget is gated on the build instead: `scripts/check-seo.ts` fails any page
   over `JS_GATE` of gzipped JS and logs the 120 KiB target. These run in
   parallel once the preview is up: the e2e in four shards, Lighthouse in
   four template shards (`LHCI_SHARD`) and the noindex pass. The `quality`
   check passes when all of them do. A pull request that changes only
   Markdown docs still deploys its preview but skips them inside each job,
   so the check still reports.
4. Writes the URL into one sticky PR comment (`<!-- pr-preview -->`). A
   dispatched run also reports a "PR preview" commit status on the branch's
   head: a pull request leaves a dispatched run's checks out of its checks
   section (CI reports a "CI" status the same way).
5. Takes 1280 and 390 px full-page screenshots of the pages the pull request
   changes (`scripts/changed-pages.ts` maps its files to pages), on this
   preview only, and links the `screenshots` artifact in a second sticky
   comment (`<!-- pr-screenshots -->`). With no preview URL (no
   credentials, a fork, or a preview job that failed before its deploy) it
   ends green with a notice and never falls back to production. `quality`
   does not wait for it.

A preview never gets indexed: its build (`PR_NUMBER` set) points every
canonical, OG card, sitemap and llms.txt link at its own host, ships a
disallow-all `robots.txt`, a `<meta name="robots" content="noindex">` and a
`_headers` rule that sends `X-Robots-Tag: noindex, nofollow` on static
assets, and the Worker adds the same header to everything it answers whenever
the build is a preview or it runs as `DEPLOY_ENV=preview` (`withIndexing`,
`src/lib/seo/agent-files.ts`). Production stays indexable.

Every build writes `_headers` (`scripts/og-images.ts`, from
`src/lib/seo/asset-headers.ts`): the asset router answers the prerendered
`robots.txt`, `sitemap.xml`, `llms.txt` and `llms-full.txt` before the Worker
runs, with no charset, so a rule gives each its `charset=utf-8` type.
`check-seo` and the e2e check it.

Closing the PR deletes the Worker and sweeps any other `leanmethodsmx-pr-*`
Worker whose PR is closed (`scripts/sweep-preview-workers.mjs`). A PR whose
state cannot be read keeps its preview. The content sync closes the pull
requests it replaces with `GITHUB_TOKEN`, whose `closed` starts no teardown,
so it runs the same sweep itself.

A preview binds the production D1. It is a new URL, never a new database.
So a preview cannot use a table its own PR adds: production's D1 gets it only
when the release migrates after the merge. Until then that PR's preview reads
the feature as unavailable (brief 05's sign-in, pageviews).

## Production

`release.yml`, on every push to `main` (or by hand: Actions, Production
release, Run workflow, to release `main` again):

1. Waits for `ci.yml` to pass on the same commit.
2. Builds, then reads the deployment serving traffic (the rollback target).
   Only "no such Worker" counts as a first release; a list it cannot read
   stops the release.
3. `cf workers versions create` uploads the new version with its secrets
   (`--secrets-file`, [Secrets](#secrets)), without serving it. A refused
   upload stops here, before D1 is touched.
4. Takes a D1 Time Travel bookmark, then applies pending migrations.
5. Sends the version 10% of traffic, smokes it with every request pinned to
   it (a version override header), then sends it 100%.
6. Re-applies the script settings, which are not part of a version:
   `cf workers triggers deploy` (workers.dev, preview URLs) and
   `scripts/apply-observability.mjs` (observability, read back and checked).
7. Any failure after the 10% shift puts the previous version back at 100%.

The first release has no previous version: it migrates, runs
`cf deploy --prebuilt` at 100%, smokes it and applies the settings.

`versions create` is strict in CI: a change made in the dashboard (a binding,
a variable that shadows a secret) makes it refuse until the dashboard and
`cloudflare.config.ts` agree again. Change settings in the config, never in
the dashboard.

## Lead mail

`POST /api/lead` (brief 04, `src/server/leads.ts`) takes the contact form
and, in order: limits the sender before anything else (`limitFirst`, then
`limitStrictly`, `src/server/rate-limit.ts`), so a flood gets 429 and never
reaches the body or Turnstile; drops a filled honeypot with a 200; refuses another site's
`Origin` (403); validates the body with the form's own schema (400); checks
Turnstile whenever the build has a site key (403), and in production refuses
every lead the same way if the Worker has lost the secret, rather than take
any token; then writes the D1 row and sends the email at once. The email goes from
`leads@eddyhdzg.com`, Reply-To the visitor.

Both key on the route and a SHA-256 of the address (IPv6: its /64), so no
log line or row holds an address. Magic-link sign-in and redeem share both
helpers, 10 a minute each (`src/server/auth.ts`). Two gates:

1. `LEAD_RATE_LIMITER` (namespace 74012), 5 a minute: cheap, but approximate
   and counted per Cloudflare location, so on its own a burst can pass it.
   Production without it answers 503 rather than run unlimited; a binding
   that throws is logged and lets the request on to the D1 count, which still
   limits it, so a broken binding never blocks every request or rolls back a
   release canary.
2. A strict D1 count behind it: one `rate_limits` row per route, address and
   10-minute window, counted up atomically; the 6th request is a 429. The
   production cron deletes ended windows. If D1 cannot count, the request
   goes on under the binding's limit. A D1 row, not a Durable Object: the
   canary uploads versions (`cf workers versions create`), and a version
   cannot carry a Durable Object class change.

Logs never hold a lead's content: a lead that is only logged, or lost, logs
its id, the length of each field and a SHA-256 prefix of the email. A test
captures every console method and fails if a name, email, phone or message
shows up.

No lead is lost to a failed send: the row keeps `notified = false`, and the
production cron (`*/15 * * * *`, `cloudflare.config.ts`) retries it until it
goes out or has had six attempts. Previews carry no cron, the `scheduled`
handler exits outside production, and the retry reads production rows only
(`deploy_env`), so a preview's lead is never sent from production.

Previews never email `LEAD_RECIPIENT` or `LEAD_BCC`, twice over:

1. Preview builds are never given them. `leadMailVars` in
   `src/lib/build-env.ts` binds the real inboxes on production only and
   `LEAD_TEST_RECIPIENT` on previews only, and `pr-preview.yml` does not even
   pass the real ones to the build.
2. At runtime, `leadDelivery` in `src/server/lead-mail.ts` (the only way the
   endpoint and the cron send) mails the real inbox only when
   `DEPLOY_ENV=production`. A preview mails `LEAD_TEST_RECIPIENT` (set: QA's
   inbox, without the BCC), or logs the lead's summary when that is unset.

Tests cover both, and `/api/health` reports `leads: inbox | test-inbox | log`
(never an address), which the preview smoke asserts is not `inbox`.

Until the release creates `leads` and `rate_limits` (see
[Previews](#previews)), a preview cannot store its leads or count strictly:
it mails `LEAD_TEST_RECIPIENT` (or logs) and answers 200, a send that also
fails answers 500, and only the binding limits it.

Rate limiter namespaces are unique across the Cloudflare account, not the
Worker: eddyhdzg uses 1 and 2 on the same account, and 1001 is the docs'
example. This repo holds 74012 (leads), 74011 (auth) and 5002 (pageviews).

## Migrations

`pnpm db:generate` writes SQL into `migrations/` from `src/server/schema.ts`.
The release applies it before any traffic moves, after the bookmark. Because
previews and production share the database and every push to `main` migrates
it, a rename or a removal ships in its own later PR, after the code that
stops reading the old shape is live. Tests apply the same files to a local D1;
`pnpm db:migrate:local` applies them to the local D1 `pnpm dev` and
`pnpm preview` use (`--local`, never the real one).

## Smoke

`node scripts/smoke.mjs <url>` asks a running Worker what no build can: the
home page is Spanish HTML with a title, its stylesheet holds compiled
utilities and self-hosted fonts, `/api/health` reaches D1 and reports the
expected `DEPLOY_ENV` and version (and, on a preview, that leads never route
to the real inbox), `/contacto` serves the form and `/api/lead` refuses an
empty body with a 400 (or a 429 once the limiter has counted 5; no lead is
stored or sent), a signed-out `/admin` redirects to `/admin/entrar` (so it is
never a static file) and that page is `noindex`, on production a sign-in POST
is not refused with `rate-limiter-unavailable` (production fails closed without
`AUTH_RATE_LIMITER`, so that version must not take traffic), unknown paths are
404, `/en` answers 200 (`FEATURE_EN`), an old WordPress URL and `/?sitemap.xml`
answer 301, the agent files answer (robots.txt names the absolute sitemap,
llms.txt lists `/index.md`, the twin is Markdown, and only a preview says
noindex), `/.well-known/search` answers Markdown (and a 400 without `q`) and
`/search/es.json` is served. It retries while isolates settle.

## Rollback

The release rolls back by itself. By hand (Eddy's call): Cloudflare
dashboard, Workers, `leanmethodsmx`, Deployments, Rollback; or with an API
token:

```bash
pnpm exec cf workers deployments list --worker leanmethodsmx
pnpm exec cf workers deployments create --worker leanmethodsmx --strategy percentage \
  --bypass-deployment-checks --versions '[{"version_id":"<previous id>","percentage":100}]'
```

A rollback never reverts D1. The release summary and the `d1-bookmark`
artifact hold the bookmark taken before its migrations; restoring it is
Eddy's call:
`pnpm exec cf d1 time-travel restore 588df4bb-5601-4580-9945-24190dc24e39 --bookmark <bookmark> --force`.

## Toggles

Optional features stay off until their flag is set at build time
(`src/lib/build-env.ts` validates them; a typo fails the build).

- **Turnstile**: `TURNSTILE_SITE_KEY` set makes production declare
  `TURNSTILE_SECRET_KEY`, and the release uploads it with the version. Keep
  the secret set whenever the variable is: a release that declares a secret
  refuses to upload without it. The lead form shows the widget once it nears
  the viewport, and `/api/lead` enforces it when the build has the site key
  (a built Worker without the secret answers 403 to every lead and logs
  `lead.turnstile_failed`; only `pnpm dev` takes leads without one, logging
  `lead.turnstile_off`). Every preview uses Cloudflare's always-pass test
  keys instead (site key `1x00000000000000000000AA`, secret
  `1x0000000000000000000000000000000AA`, both public): the build ships the
  test site key (`turnstileSiteKey`) and the Worker verifies with the test
  secret whenever `DEPLOY_ENV=preview` (`turnstileSecret`), so QA can send a
  lead, which goes only to `LEAD_TEST_RECIPIENT` (or is only logged). The
  real secret never reaches a preview.
- **Email Sending**: `CF_SEND_EMAIL=1` adds the `EMAIL` binding, allowed to
  send only from `leads@eddyhdzg.com` and `noreply@eddyhdzg.com` (sending is
  enabled on `eddyhdzg.com`).
- **/admin cache**: `ADMIN_CACHE_KV_ID` set to a KV namespace's id makes
  production bind it as `ADMIN_CACHE`. /admin's Cloudflare section is then
  read from it for 5 minutes per range, and for up to a day when Cloudflare's
  API fails. Create the namespace once (dashboard, Storage & Databases, KV),
  set the variable, then run the release. Unset, every load asks the API.
- **English** (on since M3): `FEATURE_EN=true` serves `/en` and every
  page under its translated slug (`src/i18n/url-patterns.ts`), from
  `content/en/`, with the hreflang alternates, the sitemap's English URLs,
  `/search/en.json` and an OG card per English page. CI, every preview and
  production build with it (the workflows write `"true"` themselves). The
  language switch is a link to the same page in the other language, the
  section's anchor kept: in the header between search and the theme, in
  the mobile menu and in the footer. Off, Paraglide compiles no English
  URL, so every `/en` path, `/en/api` included, is the Spanish 404, and the
  switch is a muted "EN" button named "English, coming soon"; CI's
  `spanish-only` job builds that and runs the specs that read the flag.
  To take English down, set the three workflows' `FEATURE_EN` to `""` (the
  repository variable does nothing): CI's page count and Lighthouse's
  templates follow the flag.
- **At M4** (domain move): set `workersDev` and `previewUrls` to `false` and
  add the domain in `cloudflare.config.ts`; the next release applies them
  (step 6 above). Add the domain to `AUTH_ALLOWED_HOSTS`
  (`src/server/auth.ts`) and `OWN_HOSTS`
  (`src/server/admin/cloudflare-analytics.ts`), and give it a Web Analytics
  site. Point `PRODUCTION_URL`
  (`src/lib/build-env.ts`) at the domain in the same PR: canonicals, the
  sitemap, llms.txt and the `agent:endpoint` tag follow it. Search moves to
  Cloudflare's Search for Agents
  ([`docs/search.md`](../search.md#at-the-domain-move-m4)).
