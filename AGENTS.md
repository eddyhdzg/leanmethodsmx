# Lean Methods México

The rules every agent follows in this repo. Claude Code reads this file
through `CLAUDE.md`.

## Stack

TanStack Start (React 19) on one Cloudflare Worker, `leanmethodsmx`,
configured in [`cloudflare.config.ts`](cloudflare.config.ts) and deployed with
the `cf` CLI. Pages are prerendered; the few server routes run in the Worker.
D1 + Drizzle, Paraglide JS (Spanish at `/`, English at `/en`, built with
`FEATURE_EN=true`), Tailwind 4 + shadcn/ui on Base UI. What you may install, and
what is banned: [`docs/STACK.md`](docs/STACK.md).

TanStack Start, Paraglide 3 and the `cf` CLI postdate most training data: read
their installed sources or docs before framework work, never guess an API.

## Repo map

| Path                      | Holds                                                                                   |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `src/routes/`             | One thin file per route. `api/` holds server routes. `routeTree.gen.ts` is generated   |
| `src/components/`         | React components; `ui/` is shadcn on Base UI (`components.json`), `layout/` the site shell (header, mobile menu, the navy pre-footer, footer, theme) and page blocks, `sections/` the US-site primitives pages compose (PhotoHero, Band, the cards, the method icons), `search/` the search palette |
| `src/assets/`             | Client logos and page photos (`fotos/<page>/`), imported with `?picture` for `ResponsiveImage`; the five MX method icons (`icons/`). Sources and licenses: [`docs/ASSETS.md`](docs/ASSETS.md) |
| `content/`                | Every page's text (`es/*.md`, and its English twin `en/*.md`), programs, class dates, testimonials, Doc and Sheet ids. The Spanish is synced from Google Docs and a Sheet; the English is kept by hand: [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| `src/content/`            | The content schemas, the loader that validates `content/` at build, the Markdown subset, the cohort date rules, the Docs and Sheet mapping |
| `src/i18n/`               | English slugs per page, typed by the route tree, compiled into Paraglide's URL patterns |
| `src/server/`             | Worker-only code: env, D1 + Drizzle, handlers. Tested inside workerd                    |
| `src/lib/`                | Shared helpers: `cn`, public env, locale helpers, the admin roles and pageview rules. `seo/`: head tags, JSON-LD, agent files. `search/`: the search index and ranking |
| `src/hooks/`              | React hooks: the pageview beacon, the lazy Turnstile widget of the lead form            |
| `src/styles/app.css`      | Tailwind 4 theme: the brand and shadcn tokens, light first                              |
| `messages/`, `project.inlang/` | Paraglide catalog, one JSON per locale. `src/paraglide/` is generated, not committed |
| `migrations/`             | D1 migrations from `pnpm db:generate`. The release applies them                         |
| `e2e/`                    | Playwright + axe, and the PR preview screenshots (`screenshots.spec.ts`)                |
| `test/`                   | Vitest's workerd setup: the stub Worker and the migration runner. Also the stand-in page component tests draw on with React's client (`stub-page.ts`), and the old WordPress URLs, written out by hand, that the unit test and the e2e both walk |
| `scripts/`                | Smoke, secrets, observability, preview cleanup, the TZ matrix, the content sync, the search index build, the photo import, the changed pages a PR screenshots, the Claude review, `sop.sh` (Node, CI) |
| `docs/`                   | `STACK.md`, `ASSETS.md`, runbooks in `sop/`, the architecture drawing                  |

## Rules

Code:

- No type assertions (`as`), no `any`, no non-null `!`, no `eslint-disable`,
  `biome-ignore`, `@ts-ignore` or `@ts-expect-error`. Narrow with Zod or a type
  guard.
- Semantic design tokens only (`src/styles/app.css`), never a raw color in a
  class. Breakpoints are mobile-first (min-width).
- Tailwind reads classes from `src/` only. A shadcn component no page imports
  is listed `@source not` in `app.css`; the PR that first imports it deletes
  its line (`app-css.test.ts` fails until then).
- Conditional classes go through `cn()` (shadcn's `cn` package, re-exported by
  `src/lib/utils.ts`), never a ternary.
- Missing data is `null`, never a placeholder such as "Unknown".
- New files are kebab-case. Exports are named, except where a framework needs
  a default (the Worker entry, tool configs).
- Every function stays at cyclomatic complexity 15 or lower; `pnpm lint:ox`
  fails above it.
- Content goes through the schemas in `src/content/schema.ts`; invalid content
  fails `pnpm build` and `pnpm test`, naming the file and field. Page text is
  the Markdown subset in `src/content/markdown.ts`; pages read it through the
  `getPageData` server function, so no content ships in client JS.
- No contact details in `content/` or code: the public repo gets them only
  through the `PUBLIC_CONTACT` variable, and the loader rejects an email
  address or phone number in page text.
- Cohort dates are calendar days in Monterrey (`src/content/cohort.ts`). Never
  read the host's day. Date code gets a test, and `pnpm test` runs it under
  UTC, America/Chicago and Australia/Sydney.
- Every public route's head comes from `pageHead()` (`src/lib/seo/head.ts`):
  title, description, canonical, hreflang, OG and the `.md` twin. Heads run in
  the browser too, so pass them plain data, never the Zod content layer.
- Spanish (es-MX) is the base locale. UI text lives in `messages/*.json`,
  the same keys in both (`src/lib/messages.test.ts`); no English string on a
  Spanish page, no Spanish string on an English one. Every page in
  `content/es/` has its twin in `content/en/` with the same blocks, and a
  fixed `##` section keeps its anchor (`content/sources.json` `id`) in both
  languages: look sections up by that id, never by their words.
- D1 bills rows scanned: every new query gets an index or a stated reason it
  needs none.
- Dependencies stay on their latest release.

Prose:

- No em or en dashes in prose that ships: UI copy, `README.md`, docs, PR bodies
  and commit messages. Use a period, comma, colon or parentheses.

Git and PRs:

- Branch off `main` as `<type>/<topic>` (`feat/`, `fix/`, `docs/`, `ci/`).
  Never push to `main`.
- Commit messages and PR titles use [gitmoji](https://gitmoji.dev/)
  (`✨ add command palette`).
- Stage explicit paths, never `git add -A`.
- Merge commits only: `gh pr merge <n> --merge --delete-branch`. Update a
  branch by merging `main` into it. Never rebase, squash or force-push.
- PR bodies follow [`.github/pull_request_template.md`](.github/pull_request_template.md):
  one line of what and why, a Change/Before/After table, a Gates table. No
  emoji section headers and no generated-by footer.
- Every PR: a preview URL, green CI, Lighthouse mobile 95 or more in all four
  categories, 0 axe violations.
- A PR that makes a doc wrong fixes the doc in the same PR.

## Commands

- `pnpm dev`, `pnpm build`, `pnpm preview` (the built Worker in local workerd).
- CI blocks on `pnpm typecheck`, `lint`, `lint:ox`, `knip`, `react-doctor`
  (fails on warnings, no network), `test` and `build`, then
  `scripts/check-seo.ts` on the build (heads and agent files, each page's
  gzipped JS under `JS_GATE`, no build-only package in a bundle), `pnpm e2e`
  (Playwright + axe) and Lighthouse (mobile, 95 or more) on the built Worker,
  gzipped as Cloudflare serves it (`scripts/preview-compressed.ts`): every
  public template, then the 404 and `/admin/entrar` (`LHCI_NOINDEX=1`).
  They run as parallel jobs: types and lint in one, the tests, the build
  with check-seo, the e2e in four shards (`--shard=i/4`), and Lighthouse in
  four template shards (`LHCI_SHARD=i/4`) plus the noindex pass. `verify`
  and `lighthouse` (`ci.yml`) and `quality` (`pr-preview.yml`) wait for
  them and keep the old check names. A pull request that changes only
  Markdown docs skips the build, e2e and Lighthouse steps inside those jobs
  (`.github/actions/changes`); types, lint and the unit tests still run,
  since `prose.test.ts` reads the docs, and the PR preview still deploys.
- Every PR preview also gets 1280 and 390 px screenshots of the pages the PR
  changes (`scripts/changed-pages.ts` names them, none for docs;
  `e2e/screenshots.spec.ts` takes them), linked in a sticky comment, and
  every PR a "Claude review" check that ends PASS or FAIL
  (`claude-review.yml`, `scripts/claude-review.sh`). The review skips until
  the `ANTHROPIC_API_KEY` repository secret exists.
- `pnpm sop` runs the gates with asserted test counts and the prerendered page
  count. Run it before saying anything is done.
- `pnpm check` reports lint and format problems; `pnpm fix` applies the safe
  fixes.
- Never run a remote D1 command or a deploy from a laptop. Migrations ship
  through the release; deploys through CI ([`docs/sop/deploy.md`](docs/sop/deploy.md)).

## Environment

- Two env files: `.env.local` (real values, gitignored) and `.env.example`, its
  committed mirror with the same lines and empty values.
- Bindings, flags and declared secret names live in `cloudflare.config.ts`.
  The account id is pinned there: without it the CLI deploys to whatever
  account the ambient credential belongs to.
- Optional features stay off until their flag is set: Turnstile
  (`VITE_TURNSTILE_SITE_KEY`), Email Sending (`CF_SEND_EMAIL=1`), the /admin
  KV cache (`ADMIN_CACHE_KV_ID`), English (`FEATURE_EN=true`, set in `ci.yml`, `pr-preview.yml` and `release.yml`:
  English is on everywhere but a local build without it).
- Node 24 or newer.

## Landmines

- A green build proves nothing about a deployed Worker: `scripts/smoke.mjs`
  asks the running one.
- Production and every PR preview bind the same D1. A preview is a new URL,
  never a new database. Local dev and tests use a local D1.
- A preview must never email `LEAD_RECIPIENT` or `LEAD_BCC`. Lead mail goes
  through `leadDelivery` (`src/server/lead-mail.ts`) and nothing else; preview
  builds are never given the real inboxes (`leadMailVars`).
- Worker secrets travel only through `scripts/push-secrets.mjs` in CI: with
  the version on production, PUT after each deploy on previews. Never from a
  laptop.
- Every push to `main` applies pending migrations before traffic moves, so a
  rename or a removal ships in its own later PR.
- Every binding names its resource (the D1 `id`): `cf workers versions
  create` auto-provisions anything left unnamed, and only `cf deploy` can
  turn that off.
- Drizzle's `db.transaction()` fails on D1 ("Failed query: begin"); use
  `db.batch([...])`.
- A preview shares production's D1, so it cannot use a table its own PR adds
  until the release migrates it after the merge.
- The /admin allowlist is the `ADMIN_EMAILS` secret, read only by
  `roleForEmail` (`src/lib/roles.ts`). Never commit an address.
- Better Auth reads `NODE_ENV` at runtime, which workerd leaves empty, so
  `src/server/auth.ts` sets secure cookies itself. Its session cookie is
  `__Secure-better-auth.session_token` on deployed Workers and
  `better-auth.session_token` on `pnpm dev`.
- A rate limiter's `namespace` is unique across the Cloudflare account, and
  eddyhdzg uses 1 and 2 on this one (1001 is the docs' example). This repo
  holds 74012 (leads), 74011 (auth) and 5002 (pageviews); a new limiter
  takes an unused number (`cloudflare.config.ts`). The binding is
  approximate: a strict limit is `limitStrictly`'s D1 count
  (`src/server/rate-limit.ts`).
- URLs have no trailing slash, the English home included (`/en`). Prerender
  writes `page.html` (`autoSubfolderIndex: false` in vite.config.ts) so the
  asset router serves `/page` and 307s `/page/` to it; the default
  `page/index.html` would do the opposite of the router. vite.config.ts lists
  the pages to prerender from `content/sources.json`, plus the agent files;
  nothing is crawled.
- English URLs exist only when Paraglide is compiled with `FEATURE_EN`
  (`project.inlang/paraglide.config.ts`, read by `pnpm i18n` and the Vite
  plugin alike). Without it `/en/...` is an ordinary Spanish 404, on the
  server and after hydration. The unit tests compile it off
  (`vitest.config.ts`), so `pnpm test` runs with `FEATURE_EN` unset even in
  CI, whose builds have it on; `src/i18n/url-patterns.test.ts` compiles the
  English runtime on its own.
- Old WordPress URLs 301 from the Worker (`src/lib/redirects.ts`), which
  sees them, and `/`, before the static files (`assets.runWorkerFirst` in
  cloudflare.config.ts). `/` runs the Worker only for the old
  `/?sitemap.xml`; it serves the prerendered page from `ASSETS`.
- Canonicals, OG cards, the sitemap, llms.txt and the `agent:endpoint` tag use
  the build's own origin (`siteFor` in `src/lib/build-env.ts`): a preview
  points at itself and is noindex. Public contact details come only from
  `PUBLIC_CONTACT`; this repo is public.
- `robots.txt`, `sitemap.xml`, `llms.txt` and `llms-full.txt` are prerendered,
  so the asset router answers them, not the Worker: their `Content-Type`
  comes from the build's `_headers` (`src/lib/seo/asset-headers.ts`).
- Lighthouse refuses a 404 unless `ignoreStatusCode` is set, and a noindex
  page can never pass `is-crawlable`: the 404 and `/admin/entrar` run in
  their own pass (`LHCI_NOINDEX=1`, `lighthouserc.mjs`).
- `src/paraglide/` and `.cloudflare/` are generated (`pnpm i18n`,
  `cf workers types`) and gitignored; `src/routeTree.gen.ts` is generated and
  committed.
- `ubuntu-latest` is 26.04, where `playwright install --with-deps` fails on
  its fonts: every job that installs Playwright runs on `ubuntu-24.04`
  (`.github/actions/playwright`). Skip work inside a job, never with a
  workflow `paths` filter: a workflow that never starts reports no check.
- workers.dev and preview URLs stay on until the domain moves (M4). Turn both
  off in `cloudflare.config.ts` then.
- `cn()` reads any `text-<name>` it does not know as a color, and any
  `font-<name>` as a family: `cn("text-display text-primary")` drops
  `text-display`. A custom type style is an `@utility` in `app.css` that
  sets its own size (`font-display-caps`), never a `text-*` size token.
- cmdk's own `Command.Dialog` throws: `vite.config.ts` aliases its Radix
  Dialog to `src/lib/radix-dialog-stub.ts`. Use `CommandDialog` from
  `src/components/ui/command.tsx` (Base UI).
- Pages sit 3.9 to 7.6 KiB under `JS_GATE` with English on (its URL
  patterns ride in Paraglide's runtime), which stays at 150 KiB. Shell
  and page code style links and native buttons with `buttonVariants` from
  `src/components/ui/button-variants.ts`; importing `button.tsx` puts Base
  UI's Button in every page's first chunk. Code a page needs only later is
  a dynamic `import()`: the server function (`loadPage`), the palette, the
  mobile menu, the lead form (`src/components/lazy-lead-form.tsx`, a
  screen before it scrolls into view), the program table and the
  lightbox. Artwork stays out of JS: the method icons are MX's image
  files (the US ones, inlined as SVG paths, were 8 KiB gzip of
  /consultoria's JS). A hero's file names do ride in the first chunk: the
  route that preloads a hero holds its sets, and route definitions share
  that chunk (the seven training heroes' names are 0.6 KiB of it).
- A plain `lazy()` block suspends during the prerender too: React streams it
  after the footer, hidden until an inline `$RC` script moves it, so without
  JavaScript it never shows. A block a page loads lazily goes through
  `createIsomorphicFn` (server: the static import; browser: `lazy()` with
  `keepPrerendered` from `src/lib/chunk-reload.ts` as its catch), as
  `lazy-lead-form.tsx` and `home-page.tsx` do.
  `src/components/content/prerender.test.tsx` and
  `e2e/page-layouts.spec.ts` fail on a page that leaves a boundary. Take
  the block's props by `import type`: Start's compiler counts a `typeof`
  the static import as a use, `verbatimModuleSyntax` then keeps that
  import in the browser build, and it puts the block's code back on the
  first load (`e2e/entrenamiento.spec.ts` checks the program table's).
- A page whose LCP is a photo pays, in Lighthouse's simulation, for every
  request that finishes before that photo paints (the shared JS and fonts
  included); a text LCP counts only render-blocking ones. The simulation
  is slow 4G: 150 ms round trips and a first TCP window of 14,600 bytes,
  over HTTP/1.1's six connections in ci.yml's local run (the preview's run
  in pr-preview.yml is HTTP/2, one connection). So a photo hero is
  preloaded through `pageHead(data, { hero })` with a light phone set
  (`src/lib/hero-photo.ts`), and the accent italic (Newsreader) waits
  until the hero has painted (`src/lib/accent-font.ts`). Two pages pay a
  little: a phone's first screen reaches the method icons, lazy images
  of 0.7 to 2 KB, so in Lighthouse's run /consultoria's five and
  Planeación's first three finish before the hero paints, with the 1 KiB
  chunk that lists them (`methods`, and on Planeación the lightbox
  trigger's); both still score 0.98. Keep the
  HTML inside that first window, gzipped and with its headers, where a
  page's words allow: past it, a page pays another round trip before its
  stylesheet starts (Entrenamiento was 15.7 KB). Three pages are still one
  round trip over: ¿Qué programa elegir? (17 KB), Master Black Belt and
  Black Belt (`scripts/check-seo.ts` logs each page). So the hydration
  data carries a page's blocks, never its Markdown (`ShownPage`,
  `src/content/bundled.ts`), and the footer's logo is a `<use>` of the
  header's paths (`LogoCopy`). Each tiny first-load chunk costs a round
  trip on one of the six connections: the page pieces most chunks share
  ride in one `page` chunk (vite.config.ts), even on a page that draws
  only some of them. What follows the first screen sits in `BelowTheFold`
  (`content-visibility: auto`), but Chrome still renders a box 730 px
  under a 412 x 823 phone's fold and fetches its lazy photos, so only
  content further down waits.

## Where things live

| Topic                                                     | Home                                         |
| --------------------------------------------------------- | -------------------------------------------- |
| Approved and banned packages                              | [`docs/STACK.md`](docs/STACK.md)             |
| Deploys, previews, secrets, migrations, smoke, rollback   | [`docs/sop/deploy.md`](docs/sop/deploy.md)   |
| Turnstile, Email Sending, English, workers.dev at M4      | [`docs/sop/deploy.md#toggles`](docs/sop/deploy.md#toggles) |
| How to run it, and the architecture drawing               | [`README.md`](README.md)                     |
| Search: the palette, the index, `/.well-known/search`, M4 | [`docs/search.md`](docs/search.md)           |
| Photos and icons: sources, licenses, adding one           | [`docs/ASSETS.md`](docs/ASSETS.md)           |
| Each M1 and M2 criterion, its evidence, the manual steps  | [`docs/sop/launch-checklist.md`](docs/sop/launch-checklist.md) |
