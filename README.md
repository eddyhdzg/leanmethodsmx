<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/repo-logo-dark.svg">
    <img alt="Lean Methods México" src="docs/repo-logo.svg" width="185" height="64">
  </picture>
</p>

**Live: [https://leanmethodsmx.eddyhdzg.workers.dev](https://leanmethodsmx.eddyhdzg.workers.dev)** (from the first release; [leanmethods.com.mx](https://leanmethods.com.mx) moves here at M4)

**The new leanmethods.com.mx.** Lean Six Sigma consulting and training in Mexico: Spanish first, prerendered, on one Cloudflare Worker.

## ⚡ Start

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Node 24 or newer; pnpm comes from `packageManager`. Local dev uses a local D1, never production's.

| Command | Does |
| --- | --- |
| `pnpm build && pnpm preview` | The built Worker in local workerd |
| `pnpm db:migrate:local` | Applies `migrations/` to the local D1, so the contact form can store leads locally |
| `pnpm typecheck`, `pnpm lint`, `pnpm lint:ox` | Types, Biome + Ultracite, oxlint + @shadcn/lint |
| `pnpm test` | Worker tests in workerd, then unit tests under UTC, Chicago and Sydney |
| `pnpm e2e` | Playwright + axe against `pnpm preview` |
| `pnpm sop` | Types, lint, knip, react-doctor, tests and build, with asserted test and page counts, then check-seo on the build (the JS budget among it) (CI adds e2e and Lighthouse) |

## ☁️ Deploy

- ☁️ Every PR gets its own Worker, `leanmethodsmx-pr-<n>`, smoked, checked with Lighthouse and axe, and linked in a sticky comment. It is deleted when the PR closes.
- ☁️ Every push to `main` releases a canary: CI gate, D1 bookmark and migrations, 10%, smoke, 100%, rollback on failure.
- 🔑 Nothing deploys until the repository secrets exist: [`docs/sop/deploy.md`](docs/sop/deploy.md#one-time-setup).

## ⚠️ Warnings

- 🗄️ Production and every preview share one D1 (`leanmethodsmx`). Never write to it by hand; migrations ship through the release, so a PR's preview sees its new tables only after the merge.
- 🔐 `/admin` opens only for the addresses in the `ADMIN_EMAILS` secret. Never commit an address.
- 📨 Previews never email the real lead inboxes: they mail `LEAD_TEST_RECIPIENT` or only log ([lead mail](docs/sop/deploy.md#lead-mail)).
- 💻 No deploys and no remote D1 commands from a laptop.
- 🌐 No DNS, MX or domain changes until M4. Hostinger keeps the domain and its mailboxes until then.
- 🇺🇸 English is live (M3): every page at its `/en` slug, built with `FEATURE_EN=true` in CI, previews and production. A build without the flag is the Spanish site alone, `/en` a 404. Every Spanish page has its English twin in `content/en/`, and the build fails without it.
- 📇 Contact details never go in the repo: the `PUBLIC_CONTACT` variable carries them ([setup](docs/sop/deploy.md#one-time-setup)).
- 📷 The US photos and method icons are Lean Methods Group's licensed stock: confirm Lean Methods México may reuse them before launch ([assets](docs/ASSETS.md#licenses-confirm-before-launch)).

## 🏛️ Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/leanmethods-dark.png">
  <img alt="Lean Methods México stack: one Cloudflare Worker serving prerendered pages, the lead form, search and the admin, with D1, Email Sending and Web Analytics" src="docs/leanmethods-light.png">
</picture>

The drawing is the PRD v3 plan (Nov 28, 2026). Three things changed since: `/admin` signs in with a Better Auth magic link instead of Cloudflare Access, deploys use the `cf` CLI instead of wrangler, and the Worker is named `leanmethodsmx`.

TanStack Start and React 19 on Cloudflare Workers, prerendered, with server routes in the same Worker. shadcn/ui on Base UI, Tailwind 4, Paraglide JS (Spanish at `/`, English at `/en`), D1 through Drizzle. Light theme by default; dark comes as a toggle (brief 01) and never follows the system.

| Brand | |
| --- | --- |
| Logo | The 2017 “LEAN METHODS GROUP” lockup ([`docs/repo-logo.svg`](docs/repo-logo.svg), dark: [`docs/repo-logo-dark.svg`](docs/repo-logo-dark.svg)) |
| Colors | `#116498` primary, `#4183AD`, `#70A2C1`, `#A0C1D6` |
| Fonts | Montserrat (UI, and the light tracked caps of titles), Nunito Sans (body), Newsreader italic (the accent), self-hosted |
| Photos | US and MX site photos in `src/assets/fotos/`: sources and the license check before launch in [`docs/ASSETS.md`](docs/ASSETS.md) |

## 📚 Docs

| | | |
|---|---|---|
| 🤖 | [`AGENTS.md`](AGENTS.md) | the rules every agent follows (`CLAUDE.md` loads it) |
| 🧱 | [`docs/STACK.md`](docs/STACK.md) | approved and banned packages |
| ✍️ | [`CONTRIBUTING.md`](CONTRIBUTING.md) | the site's text: Google Docs, the Sheet, the sync, email to the bot |
| ☁️ | [`docs/sop/deploy.md`](docs/sop/deploy.md) | previews, releases, secrets, migrations, smoke, rollback, toggles |
| 🚀 | [`docs/sop/launch-checklist.md`](docs/sop/launch-checklist.md) | every M1 and M2 criterion, the check that proves it, and who signs off the manual ones |
| 🔎 | [`docs/search.md`](docs/search.md) | the search palette, the index and `/.well-known/search` for agents |
| 🖼️ | [`docs/ASSETS.md`](docs/ASSETS.md) | where each photo and icon came from, how to add one, the license check before launch |
| 🗄️ | [`migrations/README.md`](migrations/README.md) | D1 migrations |
| 📝 | [`.github/pull_request_template.md`](.github/pull_request_template.md) | the PR body |
