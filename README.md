<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/repo-logo-dark.svg">
    <img src="docs/repo-logo.svg" alt="LEAN METHODS GROUP" width="185" height="64">
  </picture>
</p>

# Lean Methods México

**Live: [https://leanmethodsmx.eddyhdzg.workers.dev](https://leanmethodsmx.eddyhdzg.workers.dev)** (from the first release; [leanmethods.com.mx](https://leanmethods.com.mx) moves here at M4)

The new leanmethods.com.mx. Lean Six Sigma consulting and training in Mexico: Spanish first, prerendered, on one Cloudflare Worker in Eddy’s personal account. This drawing and the notes below were verified against [`eddyhdzg/leanmethodsmx`](https://github.com/eddyhdzg/leanmethodsmx) `main` at `dd8f890` on 10 Dec 2026 (America/Chicago).

## Start

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Node 24 or newer; pnpm comes from `packageManager` (`pnpm@12.23.0`). Local dev uses a local D1, never production’s.

| Command | Does |
| --- | --- |
| `pnpm build && pnpm preview` | The built Worker in local workerd |
| `pnpm db:migrate:local` | Applies `migrations/` to the local D1, so the contact form can store leads locally |
| `pnpm typecheck`, `pnpm lint`, `pnpm lint:ox` | Types, Biome + Ultracite, oxlint + @shadcn/lint |
| `pnpm test` | Worker tests in workerd, then unit tests under UTC, Chicago and Sydney |
| `pnpm e2e` | Playwright + axe against `pnpm preview` |
| `pnpm sop` | Types, lint, knip, react-doctor, tests and build, then check-seo on the build (CI adds e2e and Lighthouse) |

## Deploy

- Every PR gets its own Worker, `leanmethodsmx-pr-<n>`, at `https://leanmethodsmx-pr-<n>.eddyhdzg.workers.dev`, smoked, checked with Lighthouse and axe, and linked in a sticky comment. It is deleted when the PR closes.
- Every push to `main` releases a canary through the `cf` CLI: CI gate, D1 bookmark and migrations, 10%, smoke, 100%, rollback on failure.
- Nothing deploys until the repository secrets exist: see the repo’s [`docs/sop/deploy.md`](https://github.com/eddyhdzg/leanmethodsmx/blob/main/docs/sop/deploy.md#one-time-setup).

## Warnings

- Production and every preview share one D1 (`leanmethodsmx`, binding `DB`). Never write to it by hand; migrations ship through the release, so a PR’s preview sees its new tables only after the merge.
- `/admin` opens only for addresses in the `ADMIN_EMAILS` secret. This README does not list those addresses.
- Previews never email the real lead inboxes: they mail `LEAD_TEST_RECIPIENT` or only log.
- No deploys and no remote D1 commands from a laptop.
- No DNS, MX or domain changes until M4. Hostinger keeps the domain and its mailboxes until then.
- English is live (M3): every page at its `/en` slug, built with `FEATURE_EN=true` in CI, previews and production. A build without the flag is the Spanish site alone.
- Contact details never go in the repo: the `PUBLIC_CONTACT` variable carries them.

## Architecture

Verified against `eddyhdzg/leanmethodsmx@dd8f890` (10 Dec 2026). Solid nodes and edges are in the code at that SHA. The only dashed items, still described as future in the repo docs (M4), are a later swap from `/.well-known/search` to Cloudflare Search for Agents after the domain move, and the planned DNS move off Hostinger with mail records preserved. wrangler, Cloudflare Access, Astro, Radix, and Vercel are not in this stack.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/leanmethods-dark.png">
  <img src="docs/leanmethods-light.png" alt="Lean Methods México stack, verified against eddyhdzg/leanmethodsmx@dd8f890">
</picture>

```mermaid
%% Lean Methods México — verified against eddyhdzg/leanmethodsmx@dd8f890 (10 Dec 2026)
%% Solid = confirmed in code. Dashed only: Search for Agents after the M4
%% domain move, and the planned Hostinger → Cloudflare DNS move (mail kept).
%% Astro, Vercel, wrangler, and Cloudflare Access are not in this stack.
flowchart TB
  visitors["Visitors\nes at / · en live at /en"]
  agents["AI agents"]

  subgraph cf["Cloudflare · eddyhdzg · leanmethodsmx.eddyhdzg.workers.dev"]
    subgraph worker["Worker · leanmethodsmx"]
      pages["Pages / assets\nprerender + SSR · es / · en /en"]
      lead["/api/lead\nTurnstile · rate limit"]
      cmdk["Cmd+K search\nshadcn Command · JSON indexes"]
      wellknown["/.well-known/search\nagents · now · Markdown"]
      admin["/admin\ntraffic + leads"]
      files["Agent files\nllms.txt · .md · sitemap · JSON-LD"]
    end
    d1["D1 leanmethodsmx · binding DB · shared\nanalytics · leads · sessions"]
    mail["Email Sending\nleads@eddyhdzg.com\nnoreply@eddyhdzg.com"]
    betterauth["Better Auth\nmagic links · allowlist\nTurnstile · rate limit"]
    web["Web Analytics\nRUM · separate from D1"]
    cron["Cron (prod)\nretries unsent leads every 15 min"]
    aisearch["Search for Agents\nafter domain move (M4)"]
  end

  host["Hostinger\nDNS + mailboxes today"]
  inbox["Client inbox\nleads · BCC Eddy"]
  gdocs["Google Docs\none Doc per page"]
  sheet["Google Sheet\nprograms and dates"]

  ts["TanStack Start\nReact 19 · prerender + SSR"]
  shadcn["shadcn/ui\non Base UI"]
  tw["Tailwind v4"]
  pnpm["pnpm"]
  cfcli["cf CLI\ndeploy · canary · versions"]
  gha["GitHub Actions\nCI · canary · leanmethodsmx-pr-<n> · Docs / Sheet sync"]

  visitors -->|HTTPS| pages
  pages -->|POST| lead
  lead -->|leads backup| d1
  lead -->|alert| mail
  mail -->|to client · BCC Eddy| inbox
  pages -->|pageviews| d1
  pages -->|client| cmdk
  pages -->|beacon| web
  agents -->|now| wellknown
  agents -->|llms.txt / .md| files
  wellknown -.->|later swap| aisearch
  betterauth -->|protects| admin
  betterauth -->|sessions| d1
  betterauth -->|magic links| mail
  cron -->|retries| d1
  host -.->|planned domain move · mail kept| cf
  gdocs -->|sync PR + preview| gha
  sheet -->|sync PR + preview| gha
  ts -->|runtime| worker
  pnpm -->|build| cfcli
  gha -->|CI / preview| cfcli
  cfcli -->|deploy| worker

  classDef later stroke-dasharray: 5 5
  class aisearch later
```

**Site theme.** Light mode is the default. Dark mode is a toggle stored in localStorage. The site does not follow the system theme (`src/lib/theme.ts`).

**Stack, as in the code.** TanStack Start and React 19 on Cloudflare Workers (`cloudflare.config.ts` via the `cf` CLI 1.0, not wrangler), with prerendered pages plus SSR where needed. shadcn/ui on Base UI, Tailwind v4, pnpm 12. Spanish at `/`, English live at `/en` (`FEATURE_EN=true` in CI, previews and production; Paraglide JS). Cmd+K (shadcn Command / cmdk) over build-time JSON indexes (`/search/es.json` and `/search/en.json`); agents hit `/.well-known/search` until M4. Contact form: Turnstile, rate limiting (`LEAD_RATE_LIMITER` plus a D1 count), and Cloudflare Email Sending from `leads@eddyhdzg.com` to the client inbox (`LEAD_RECIPIENT`) with a BCC (`LEAD_BCC`). Reply-To is the visitor. The client address is not named here. Production cron retries unsent leads every 15 minutes. Previews never receive the real inboxes.

D1 (`leanmethodsmx`, binding `DB`) is shared by production and every preview, and holds page-view analytics (`POST /api/pv`), a backup of each lead, and Better Auth sessions. `/admin` is protected by Better Auth magic links, not Cloudflare Access. Only addresses in the `ADMIN_EMAILS` secret can sign in (this README does not list them). The sign-in form (`/admin/entrar`) has Turnstile and a rate limit (`AUTH_RATE_LIMITER`, then a strict D1 count: 10 a minute). Cloudflare Email Sending delivers the link from `noreply@eddyhdzg.com`. Each link expires in 15 minutes, works once, and opens a confirm page whose button is “Entrar”; a GET never redeems the token. Cloudflare Web Analytics is a separate RUM beacon (production only; previews are kept out of those numbers). Workers Observability logs every request and traces 10%.

Dad edits one Google Doc per page and one Sheet for programs and dates; a GitHub Action (`sync-content.yml`) pulls them nightly at 02:15 America/Chicago and opens a PR with a preview. Agent files include `llms.txt`, `llms-full.txt`, per-page Markdown, `sitemap.xml` and JSON-LD. Astro, Radix, wrangler, Cloudflare Access, and Vercel are not in this stack.

## Brand

The current Mexico logo is the 2017 “LEAN METHODS GROUP” lockup (`docs/repo-logo.svg`). The wordmark is navy on a transparent ground, so the README and the diagram use a dark-mode variant (`docs/repo-logo-dark.svg`) that keeps the original four-color mark and paints the wordmark in pale steel for contrast.

| Role | Hex |
| --- | --- |
| Primary navy | `#116498` |
| Mid blue | `#4183AD` |
| Steel | `#70A2C1` |
| Pale steel | `#A0C1D6` |

The site uses self-hosted Montserrat (labels and UI), Nunito Sans (body), and Newsreader italic (display). This diagram keeps the usual stack-diagram fonts (Geist and JetBrains Mono) so it stays consistent with Eddy’s other architecture drawings.

## Docs

| | | |
|---|---|---|
| Facts | [facts.md](facts.md) | each fact with its source and the SHA it was checked against |
| Verify | [VERIFY.md](VERIFY.md) | verification log and lint |
| Diagram source | [src.html](src.html), [stack.mmd](stack.mmd), [build/gen.py](build/gen.py) | generator and Mermaid |
| Exports | [docs/](docs/) | light/dark PNG and SVG, plus the logos |
| Repo | [`AGENTS.md`](https://github.com/eddyhdzg/leanmethodsmx/blob/main/AGENTS.md), [`docs/STACK.md`](https://github.com/eddyhdzg/leanmethodsmx/blob/main/docs/STACK.md), [`docs/sop/deploy.md`](https://github.com/eddyhdzg/leanmethodsmx/blob/main/docs/sop/deploy.md), [`docs/search.md`](https://github.com/eddyhdzg/leanmethodsmx/blob/main/docs/search.md), [`CONTRIBUTING.md`](https://github.com/eddyhdzg/leanmethodsmx/blob/main/CONTRIBUTING.md) | rules, approved packages, deploy runbook, search, content sync |
