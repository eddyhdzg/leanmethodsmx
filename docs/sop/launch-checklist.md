# Launch checklist

Every engineering acceptance criterion of M1 (parallel build) and M2 (soft
launch on workers.dev) in the PRD, what proves it, and its status. Audited on
`main` at `b6421b6` (#1 to #10) against a local build and production
(https://leanmethodsmx.eddyhdzg.workers.dev, read-only GETs), Nov 29 2026.

- **covered**: an automated check in CI (or in every release's smoke) already
  enforced it on `main`.
- **fixed in this PR**: it was a gap or a bug on `main`, and the M2 readiness
  PR (`feat/soft-launch-readiness`) adds the check or the fix.
- **manual: who**: only a person can do it; the cell names who.

CI here means `ci.yml` on the local build (vite preview, local D1) and
`pr-preview.yml` on the deployed preview; both run the e2e and Lighthouse.
Spec names are `file: "test title"`; a title with `${path}` runs once per page.

## M1: parallel build

| Criterion | Evidence | Status |
| --------- | -------- | ------ |
| All Spanish pages are prerendered (the PRD says 13; `content/sources.json` lists 15) | `ci.yml` "Prerendered pages" (30 or more since English is on: 15 Spanish, 15 English); `scripts/sop.sh` `WANT_PAGES`; `check-seo` `checkSitemap`, whose loc set must equal the prerendered pages; `src/content/load.test.ts`: "has one page per route in Spanish and in English, each with an English slug"; `e2e/content.spec.ts`: "${path} is prerendered Spanish with no axe violations" (200, `es-MX`, one `h1`, no shortcode, no English UI text, and now no redirect) | covered |
| ... from synced Docs and the Sheet | The sync's mappings: `src/content/sync.test.ts`, where links copied from the old WordPress site and soft line breaks (U+000B) no longer break it (fixed in this PR). The sync has never run: `GOOGLE_SERVICE_ACCOUNT_JSON` is not set and all 15 Doc ids are `null`, so the pages are the hand-ported copy | manual: Eddy ([`CONTRIBUTING.md`](../../CONTRIBUTING.md#setup): the service account secret, the 15 Docs and their ids, sharing, the Actions permission to open PRs, a first run) |
| The mobile Sheet nav passes keyboard tests | `e2e/layout.spec.ts`: "at 360 px Enter or Space on the hamburger opens the Sheet on its first link, and Esc gives focus back", "Tab walks the open mobile menu in order and wraps, and Shift+Tab never leaves it", "Enter on a link in the mobile menu goes there and closes the menu", "Enter on the mobile menu's close button closes it and gives focus back", and the existing "at 360 px the hamburger opens a Sheet that keeps Tab inside and gives focus back on Esc" | fixed in this PR (the menu was only opened by a click; Shift+Tab, the tab order and keyboard activation were untested) |
| The theme toggle passes keyboard tests | `e2e/layout.spec.ts`: "at 1280 px the header toggle shows a focus ring and switches the theme from the keyboard", "the toggle in the open mobile menu switches the theme from the keyboard, and the menu stays open", "a stored dark theme shows as pressed on the header toggle once the page hydrates" | fixed in this PR (the toggle was only clicked, and never inside the menu) |
| A test lead reaches the lead recipient plus the BCC with Reply-To set, and is stored in D1 | `src/server/leads.test.ts`: "stores a valid lead, emails it and marks it notified" (the row's every field; the email's recipient, BCC, Reply-To and subject, and every field in its text: extended in this PR), "hands the row and the email to waitUntil, so a closed tab cannot cancel them", "keeps the lead when the email fails, and the cron sends it"; `src/server/lead-mail.test.ts` (production mails the real inbox with the BCC, previews never do); the preview smoke asserts leads never route to the real inbox | covered |
| ... in under a minute, on production | The email is sent within the request (no queue), as the tests above show; only a real inbox shows the delivery time | manual: Eddy (one lead from a browser on production `/contacto`: it arrives at `LEAD_RECIPIENT` and the BCC within 60 s, Reply-To is the visitor, the row is in `/admin`) |
| A bad Turnstile token gets a 403 | `src/server/leads.test.ts`: "answers 403 to a failed or missing Turnstile token: no row, no email", "refuses a bad token, or none, in production when the Worker lost its Turnstile secret: 403, no row, no email" (new), "still takes a lead without the Turnstile secret on `pnpm dev`, and logs that the check is off" (new); `src/server/auth.test.ts`: "refuses a missing or failed Turnstile token with 403 and sends nothing" (the magic link); `src/server/turnstile.test.ts`; `e2e/lead-form.spec.ts`: "a refused verification (403) says so in Spanish and offers a retry" (new) | fixed in this PR (a production Worker that lost `TURNSTILE_SECRET_KEY` accepted every token; it now answers 403) |
| /admin requires a magic-link sign-in from an allowlisted email | `src/server/auth.test.ts` ("mails an allowlisted address a Spanish link", "answers any other address the same way, writing and sending nothing", "never signs in or spends the token on a GET", "signs in on the POST, once"); `src/lib/roles.test.ts`; `src/server/admin/require-admin.test.ts`; `src/server/admin/dashboard.test.ts`: "refuses the cards, the traffic and the overview without an admin session"; `e2e/admin.spec.ts`: "signed out, /admin goes to the sign-in page", "opening a magic link signs no one in until Entrar"; the smoke (signed-out `/admin` redirects, the sign-in page is `noindex`) | covered |
| ... for each owner, on production | Every test mocks the email binding | manual: Eddy (one real sign-in per address in `ADMIN_EMAILS`) |
| /admin shows Cloudflare and D1 numbers and leads | `src/server/admin/dashboard.test.ts` ("the cards", the traffic, the leads); `src/server/admin/cloudflare-analytics.test.ts`; `src/components/admin/cards.test.tsx` (the cards' states, new) | covered |
| ... with production's numbers | The Cloudflare GraphQL call is mocked in every test | manual: Eddy (signed in on production: the chart, the three cards, the latest leads) |
| /admin links to every Doc and the Sheet | `src/server/admin/content-sources.ts` lists every page, a page without a Doc as "(Google Doc pendiente)"; `src/server/admin/dashboard.test.ts`: "links the Sheet, each Doc in file order (null until it exists), and the sync runs", "lists every page's Doc and the Sheet from the committed content/sources.json"; `src/components/admin/cards.test.tsx`: "links a Doc that exists and lists one still null as pending, unlinked"; `src/content/load.test.ts`: "names a page with no docs key and a docs key with no page" | fixed in this PR (with all 15 ids `null`, the card showed no Doc and no sign that any was missing) |
| Public pages never prompt for login (and never set an auth cookie) | `e2e/admin.spec.ts`: "${path} never asks for a login, sets no auth cookie and loads no admin code", for the 15 pages and the 404: no `set-cookie` or `www-authenticate` on the page, no redirect, no sign-in form or password field, no auth cookie from any response of the load or in the browser after the pageview beacon has fired (its `pv_vid` is not an auth cookie), and no admin code in any script | fixed in this PR (only `/` was checked, for admin code; no cookie was checked) |
| Cmd+K finds every page, program and cohort without accents | `src/lib/search/search.test.ts`, over the real index: "ranks $title first for $query" (the 15 pages, a program page as its program), "ranks the program $name first for $query" (the 6 programs), "finds every upcoming cohort by its program's name", "leads to every page content/sources.json lists, and nowhere else", "has accented titles, so the queries really drop accents", and on fixtures "finds a cohort by its accented city and by En línea, typed without accents"; `e2e/search.spec.ts`: "puts every page and program first for its title typed without accents" (the first option, and Enter on a page and a program), "offers a retry when the index fails, and loads it on Enter". The palette listed Páginas before Programas whatever ranked first, so "champion" plus Enter opened `/entrenamiento/que-programa-elegir`: its groups now follow their best hit | fixed in this PR (two hand-picked queries before, and the wrong first row for 10 of 21 queries). No cohort is upcoming today, so the real-content cohort loop is empty and a fixture cohort carries that part |
| /.well-known/search returns Markdown | `src/server/agent-search.test.ts` (the Search for Agents shape, the 400s, HEAD, QUERY, 10 results at most); `e2e/search.spec.ts`: "GET answers Search for Agents Markdown", "QUERY with a JSON body answers the same way", "a missing q is a Markdown 400"; the smoke | covered |
| ... and finds every page and program without accents | `src/server/agent-search.test.ts`: "answers $query with $twin first" (the 21 titles and names over the real index, in workerd), "is accent blind: certificacion leads with Certificación Black Belt"; `e2e/search.spec.ts`: "GET puts the twin first for every page title and program name typed without accents" | fixed in this PR |
| llms.txt passes validators | `scripts/check-seo.ts` `checkLlms` (the llmstxt.org layout: `# Lean Methods México`, a `>` summary, `## ` sections of `- [text](absolute url)` links, `## Optional` last, every twin listed); `e2e/seo.spec.ts`: "every llms.txt link answers 200, in Markdown for the twins and the search", "the agent files declare UTF-8"; `src/lib/seo/agent-files.test.ts`; Lighthouse's `llms-txt` audit at 1; the smoke | fixed in this PR (the llmstxt.org structure and the links were unchecked, and production served it without a charset) |
| The .md twins pass validators | `e2e/seo.spec.ts`: "every sitemap page links a Markdown twin whose canonical is the page" (200, `text/markdown; charset=utf-8`, front matter that parses); `src/lib/seo/agent-files.test.ts`: "open with YAML front matter whose every value parses as a string"; `check-seo` (every page links its twin) | fixed in this PR (only `/index.md` was fetched) |
| The sitemap passes validators | `scripts/check-seo.ts` `checkSitemap` (namespaces, absolute locs, lastmod, exactly the pages); `src/lib/seo/agent-files.test.ts`; `e2e/seo.spec.ts`: "every sitemap URL answers 200 HTML with the build's hreflang alternates" | fixed in this PR (no test fetched every loc) |
| JSON-LD passes validators | `scripts/check-seo.ts` `checkJsonLd`, on every built page: `@context` is `https://schema.org`, each node has a `@type` that `jsonld.ts` emits and that type's required properties, nothing is `null`, every URL is absolute https on the site (or `wa.me`), and the breadcrumbs count from 1 and end at the canonical; `checkSearchIndex`: `search/es.json` lists exactly the prerendered pages; `src/lib/seo/jsonld.test.ts` (fixtures, and the real programs and cohorts, new); `src/lib/seo/head.test.ts` | fixed in this PR (built pages were only checked for valid JSON and an Organization) |
| ... in Google's Rich Results Test and validator.schema.org | Not automated: an external tool (Google retired Course rich results; validator.schema.org still reads them) | manual: Eddy (optional: home, a program page, the calendar once a cohort is upcoming) |

## M2: soft launch on workers.dev

| Criterion | Evidence | Status |
| --------- | -------- | ------ |
| Lighthouse 100 target (95 or more enforced) on every template | `lighthouserc.mjs`: the 10 public templates (home, `/consultoria` and its subpage, `/entrenamiento`, a program, the calendar, `/entrenamiento/que-programa-elegir`, `/quienes-somos`, `/contacto`, `/aviso-de-privacidad`; the run fails if the sitemap lacks one), then the 404 and `/admin/entrar` (`LHCI_NOINDEX=1`, skipping only `is-crawlable` and `http-status-code`); two steps in `ci.yml` and in `pr-preview.yml`; `src/lib/lighthouserc.test.ts` pins both URL lists, the skipped audits and the fail-closed sitemap check; scores in the PR | fixed in this PR (7 of 12 templates were audited; the 404 and the sign-in page lacked a description, and the 404 used the home's title) |
| axe shows 0 issues | `e2e/a11y.spec.ts`: "${path} has no axe violations in ${theme}" for the 15 pages, the 404 and `/admin/entrar`, and "${state} has no axe violations in ${theme}" for the palette with and without results, while its index loads and after it failed, the open mobile menu, the lead form's field errors and failed send, and the sign-in page's two answers; light and dark, in both Playwright projects (desktop and Pixel 7); WCAG 2.0 to 2.2 A and AA plus axe's best practices. Each of those tests also fails on a console error or an uncaught exception (Lighthouse counts them only inside best practices, where one still scores 0.96) | fixed in this PR (dark covered 3 pages; two violations fixed: text inside the palette's empty listbox, and the dark retry button at 4.29:1) |
| Dad approves the Spanish copy through the Docs flow | Needs the Docs first (the M1 setup row) | manual: Alberto, after Eddy's setup |
| Eddy signs off | | manual: Eddy |

## Also checked for the launch

| Criterion | Evidence | Status |
| --------- | -------- | ------ |
| The 24 URLs of the old WordPress sitemap reach their new page, plus `/wp-admin` (and below), `/feed` and `/?sitemap.xml` | `test/old-wordpress-urls.ts`, the old sitemap written out by hand: `/` stays 200, the other 23 answer one 301 with and without their slash (slashless `/entrenamiento` and `/quienes-somos` are the pages themselves); `e2e/content.spec.ts`: "every old WordPress URL lands on the page the hand-written table names, in one hop" (55 answers, then each target is a 200) and "every URL in the redirect map answers 301 with its page on this site"; `src/lib/redirects.test.ts`: "number 24 in the old sitemap, each listed with its slash", "go where the hand-written table says, with or without their slash", "are in oldUrls() with the table's page, except those below /wp-admin/"; the smoke (one old page and `/?sitemap.xml`). Production answered 47 of 47 probes correctly | fixed in this PR (the walk took its expectations from the redirect map itself, so a deleted entry deleted its own check, and it accepted a 301 with no Location) |
| Production stays noindex until M4 (brief 06: "Eddy decides") | Production is indexable: `robots.txt` says `Allow: /`, and no page or `.md` sends `X-Robots-Tag` or a robots meta. `check-seo`, `e2e/seo.spec.ts` and the smoke all enforce an indexable production, as [`deploy.md`](deploy.md#previews) states | manual: Eddy decides. Verified, not changed |

## Not in this PR

Found by the audit, left for a decision or a later PR:

- Release gates (Engineer): the production smoke could also assert `leads: inbox`, every page, twin and old URL, and a first search hit; `release.yml` could run `check-seo` and Lighthouse on the artifact it ships; CI asserts no e2e or vitest totals (only `pnpm sop` does).
- The signed-in `/admin` (dashboard and "Sin acceso") is never rendered by axe or Lighthouse: CI has no way to sign in.
- The mobile Sheet stays open when the viewport crosses 768 px (a phone rotated with the menu open); focus then returns to the hidden hamburger.
- Sheet errors from the schema name `content/*.json` and an index, not the tab, row and column the sync promises (`src/content/sync.ts`).
- The sitemap is checked by structure, not against the sitemaps.org XSD.
- Sheet freshness: an ended cohort stays on the prerendered pages until the next release (no scheduled rebuild).
- WebKit and Firefox are not in the e2e projects; a real-device pass (VoiceOver, TalkBack) is manual.
- An in-person or hybrid cohort without a city (the Sheet allows it) would emit a JSON-LD `Place` with a `null` name. `check-seo` now fails that build; requiring the city in `CohortSchema`, or no `Place` without one, would name the row instead.
- CI's e2e runs against a local D1 with no tables (no `pnpm db:migrate:local` step): every pageview logs a failed insert, and no e2e sends a lead through the Worker into D1 (the worker tests do). The failed insert's log line also carries the query's values.
- After a menu link navigates, focus returns to the hamburger, not to the new page's content; the Sheet's close button is the last Tab stop but drawn top right.
- The magic-link sign-in checks its Turnstile token without the widget's action, unlike the lead form.
- A Doc link to an old WordPress upload (`/wp-content/...`) fails the sync with a message that does not say why.
- A tap on the hamburger before the page hydrates is lost (the search triggers are counted from module load; the menu's is not). On a slow preview, an e2e test that tapped it right after the page loaded was flaky; the tests now wait for hydration first.

## Re-run it

```bash
pnpm sop                                   # types, lint, tests (counted), build, check-seo
pnpm build && pnpm e2e                     # Playwright + axe on the built Worker
pnpm exec lhci autorun                     # Lighthouse, the public templates
LHCI_NOINDEX=1 pnpm exec lhci autorun      # Lighthouse, the 404 and /admin/entrar
```
