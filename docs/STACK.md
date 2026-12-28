# Stack

One Cloudflare Worker serves the whole site: prerendered pages, the few
server routes, and the static assets. Anything new that is not on this page
needs Eddy's approval before it goes in. `package.json` holds the full
dependency list and the versions.

## Cloudflare

[`cloudflare.config.ts`](../cloudflare.config.ts) is the source of truth for
every binding, resource id, flag and secret name. Account: Eddy's personal
account, `109e7b284e1891b3a16c1a649f5f3143`, pinned in the config.

|                      |                                                                                                                         |                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Workers**          | The site. One Worker, `leanmethodsmx`, Smart Placement, served at `leanmethodsmx.eddyhdzg.workers.dev` until M4         | [docs](https://developers.cloudflare.com/workers/)                                        |
| **Static Assets**    | Prerendered HTML, JS, CSS and the self-hosted fonts                                                                     | [docs](https://developers.cloudflare.com/workers/static-assets/)                          |
| **D1**               | `leanmethodsmx` (`588df4bb-5601-4580-9945-24190dc24e39`), bound as `DB`, through Drizzle. Production and previews share it | [docs](https://developers.cloudflare.com/d1/)                                             |
| **Observability**    | Logs for every request, traces for 10%                                                                                  | [docs](https://developers.cloudflare.com/workers/observability/)                          |
| **Version Metadata** | The deployed version on `/api/health`, which the release smoke pins                                                     | [docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/version-metadata/) |
| **Rate Limiting**    | The cheap first gate, `limitFirst` (`LEAD_RATE_LIMITER`, 74012; `AUTH_RATE_LIMITER`, 74011); `limitStrictly`'s D1 count backs it on `/api/lead` and on magic-link sign-in and redeem. Namespace ids are account-wide | [docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)       |
| **Cron Triggers**    | Production only: retries unsent leads every 15 minutes                                                                  | [docs](https://developers.cloudflare.com/workers/configuration/cron-triggers/)            |
| **Optional**         | Turnstile (`VITE_TURNSTILE_SITE_KEY`), Email Sending (`CF_SEND_EMAIL=1`) and the /admin KV cache (`ADMIN_CACHE_KV_ID`), each off until its flag is set: [toggles](sop/deploy.md#toggles) |                                                                                           |
| **Web Analytics**    | RUM beacon, separate from D1 (brief 05)                                                                                 | [docs](https://developers.cloudflare.com/web-analytics/)                                  |
| **`cf` CLI**         | Deploys, versions, migrations, types                                                                                    | [docs](https://www.npmjs.com/package/cf)                                                  |

## Frontend

|                    |                                                                                                  |                                    |
| ------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------- |
| **React 19**       | UI                                                                                               | [docs](https://react.dev)          |
| **TanStack Start** | SSR framework, file routes, prerender                                                            | [docs](https://tanstack.com/start) |
| **shadcn/ui**      | Components on Base UI (`src/components/ui`, `components.json`), with lucide-react icons, tw-animate-css and cmdk (Command; its Radix Dialog dependency is aliased to a stub in `vite.config.ts`, since the palette uses Base UI's) | [docs](https://ui.shadcn.com)      |
| **Tailwind 4**     | Styling, semantic tokens in `src/styles/app.css`                                                 | [docs](https://tailwindcss.com)    |
| **Paraglide JS**   | i18n: `es` at `/`, `en` at `/en` (built with `FEATURE_EN`), translated slugs (`src/i18n`)          | [docs](https://inlang.com/m/gerre34r/library-inlang-paraglideJs) |
| **Fontsource**     | Self-hosted Montserrat (UI, and the light tracked caps of titles), Nunito Sans (body), Newsreader italic (the accent: eyebrows, taglines, button labels), latin and latin-ext only. Montserrat and Nunito Sans are the variable packages; Newsreader is the static `@fontsource/newsreader` italic 400, the one weight the site uses (24 KB against the variable file's 65 KB). It is never preloaded, and with JavaScript on it loads only after the hero has painted (`src/lib/accent-font.ts`). The variable Newsreader stays for the OG cards' optical-size axis | [docs](https://fontsource.org)     |
| **vite-imagetools** | AVIF and WebP at build time for `?picture` image imports (sharp underneath), shown by `ResponsiveImage`. Build-time only: `scripts/check-seo.ts` fails if it or sharp reaches a bundle | [docs](https://github.com/JonasKruckenberg/imagetools) |
| **TanStack Query** | /admin reads its server functions (brief 05)                                                     | [docs](https://tanstack.com/query) |

Briefs add only what they need: TanStack Query and Form (05, 04), the Command
palette (03), Better Auth (05). The lead form (04) needed neither: native
controls, the shared schema on `zod/mini` (the browser's copy of Zod) and
Turnstile loaded from Cloudflare only when the form nears the viewport. The
form's own code loads the same way (`src/components/lazy-lead-form.tsx`).

## Backend

|             |                                                   |                                  |
| ----------- | ------------------------------------------------- | -------------------------------- |
| **Drizzle** | ORM and `drizzle-kit generate` for `migrations/`  | [docs](https://orm.drizzle.team) |
| **Better Auth** | /admin magic-link sign-in, sessions in D1 (brief 05) | [docs](https://www.better-auth.com) |
| **Zod**     | Content schemas, env, every request body          | [docs](https://zod.dev)          |

## Tooling

|                                   |                                                                                                   |                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **pnpm 12**                       | Package manager, pinned by `packageManager`. One app, no Turborepo                               | [docs](https://pnpm.io)                           |
| **Biome, Ultracite**              | Lint and format (`biome.jsonc`). `pnpm lint`, `pnpm check`, `pnpm fix`                            | [docs](https://www.ultracite.ai)                  |
| **oxlint, @shadcn/lint**          | `pnpm lint:ox`: correctness rules, complexity cap 15, no `as` or @ts- comments, Tailwind class checks (`.oxlintrc.json`) | [docs](https://oxc.rs)                            |
| **knip**                          | Dead code and unused dependencies (`pnpm knip`)                                                   | [docs](https://knip.dev)                          |
| **react-doctor**                  | React diagnostics, a CI gate that fails on warnings; no score upload, no supply-chain lookup     | [docs](https://www.npmjs.com/package/react-doctor) |
| **TypeScript, Node**              | Types; scripts run on Node 24 directly (`.ts` through Node's type stripping), no runner package  | [docs](https://www.typescriptlang.org)            |
| **vitest + @cloudflare/vitest-plugin** | Worker code runs its tests inside workerd against a local D1; pure code runs in Node under three time zones | [docs](https://developers.cloudflare.com/workers/testing/vitest-integration/) |
| **@playwright/test + @axe-core/playwright** | End-to-end and accessibility checks. **Approved by Eddy on 2026-11-28 for e2e and axe only, never scraping**. Also the PR preview screenshots of this site's own changed pages (`e2e/screenshots.spec.ts`), asked for in the CI speedup brief (Dec 14 2026) | [docs](https://playwright.dev) |
| **fontkit, sharp**                | Build-time OG cards (`scripts/og-images.ts`): fontkit turns the self-hosted Newsreader and Montserrat into glyph paths, sharp rasterizes the SVG to PNG. sharp also runs the one-off photo import (`scripts/shrink-photos.ts`, [`ASSETS.md`](ASSETS.md)). Approved by Engineer, Nov 29 2026 (dev-only, build-time OG generation); `scripts/check-seo.ts` fails the build if either reaches the Worker or a client bundle | [docs](https://github.com/foliojs/fontkit) |
| **Lighthouse CI**                 | Mobile scores, at least 95 in every category, on each PR preview. Approved by Eddy on 2026-11-28 | [docs](https://github.com/GoogleChrome/lighthouse-ci) |
| **GitHub Actions**                | CI, one preview Worker per PR, the production canary on every push to `main`, the nightly content sync, the Claude review | [docs](https://docs.github.com/actions)           |
| **Google Docs and Sheets APIs**   | The content sync (`scripts/sync-content.ts`): native `fetch` and a service account, no SDK       | [docs](https://developers.google.com/workspace)   |
| **Anthropic Messages API**        | The "Claude review" check (`scripts/claude-review.sh`): `curl` and `jq` on the runner, no SDK, skipped until the `ANTHROPIC_API_KEY` secret exists. Asked for in the CI speedup brief (Dec 14 2026) | [docs](https://platform.claude.com/docs/en/api/messages) |

## Not used

| Don't use                                              | Use instead                                      |
| ------------------------------------------------------ | ------------------------------------------------ |
| `wrangler`                                             | `cf`                                             |
| Turborepo, workspaces                                  | one flat app until a second package exists       |
| ESLint, Prettier                                       | Biome, Ultracite, oxlint                         |
| `playwright` (full package), `puppeteer`, `jsdom`, `cheerio` | `@playwright/test` for e2e, axe and the PR preview screenshots of this site's own pages only |
| Radix as the shadcn primitive                          | Base UI                                          |
| `axios`, `got`, `node-fetch`                           | native `fetch`                                   |
| `ts-node`, `tsx`, `bun`                                | `node` (type stripping)                          |
| Google Fonts CDN, any third-party font host            | Fontsource, self-hosted                          |
| Google Analytics, third-party trackers                 | Cloudflare Web Analytics, first-party D1 beacon  |
| Cloudflare Access for `/admin`                         | Better Auth magic link (brief 05)                |
| Vercel, Astro, Next.js, Firebase                       | this stack                                       |
