# Contributing content

Every word on the site lives in [`content/`](content), validated at build by
[`src/content/load.ts`](src/content/load.ts): invalid content fails
`pnpm build`, `pnpm test` and the sync, each problem named with its file and
field (or its Doc and heading, or its Sheet tab and row).

| File | Holds | Written by |
| --- | --- | --- |
| `content/es/<page>.md` | One page: front matter (`title`, `description`, `updated`), then Markdown | The page's Google Doc |
| `content/en/<page>.md` | The same page in English, at its `/en` URL: the same blocks in the same order (headings, paragraphs, lists, links), each fixed section under its English heading | By hand, from the Spanish |
| `content/en/programs.json` | Each program's English name, by slug (the Sheet's are Spanish) | By hand |
| `content/programs.json` | Programs: hours, modalities, modules. A card's summary is the first sentence of the program's page: its first paragraph or bullet without a link | Sheet tab **Programas** |
| `content/cohorts.json` | Class dates | Sheet tab **Fechas** |
| `content/testimonials.json` | Approved testimonials (`permiso = sí` only) | Sheet tab **Testimonios** |
| `content/stats.json` | A page's figures by page id: /entrenamiento's counters (10,521 Ejecutivos & Champions...), which the MX page heads with nothing. Each `label` as MX prints it and `en`, its English | By hand |
| `content/program-matrix.json` | The program table on /entrenamiento and ¿Qué programa elegir?: which phases of which level each program covers, its column labels as the MX table prints them, and `en`: the levels' and phases' English names. The pages' `.md` twins and llms-full.txt print it as a table | By hand |
| `content/fixes/<name>.json` | A held correction to one page's MX text (`hours.json`: the Yellow and Green Belt hours and exams on ¿Qué programa elegir?): each `mx` text and its `fixed` text. Off (`"enabled": false`) the page shows the MX text; on, the fixed one. The build fails if an `mx` text is no longer on its page. It corrects the Spanish page only: turning one on, make the same change in `content/en/<page>.md` | By hand |
| `content/sources.json` | The Sheet id (`sheetId`), each page's Doc id (`docs`), each page's path and fixed `##` sections (`pages`): each section's heading in Spanish (`es`) and English (`en`), and `id`, its anchor in both languages (`/quienes-somos#nuestras-raices`, `/en/about#nuestras-raices`). /admin links to the Docs and the Sheet | By hand |

Contact details (email, phone, WhatsApp, address) are never in `content/`:
the repo is public. They come from the `PUBLIC_CONTACT` repository variable
([deploy runbook](docs/sop/deploy.md#one-time-setup)), and the build refuses
an email address or phone number in any page or testimonial.

## How a change reaches the site

1. **Google Docs and the Sheet** (the usual path). Alberto edits a Doc or the
   Sheet. Every night at 02:15 (Monterrey), or by hand from Actions, Sync
   content, Run workflow, [`sync-content.yml`](.github/workflows/sync-content.yml)
   pulls them, validates the result and opens a pull request
   "📝 sincronizar textos" with a preview link. Eddy checks the preview and
   merges; the release ships it. A newer sync closes the older pull request.
   Its checks are the "CI" and "PR preview" statuses in its merge box: the
   runs the sync starts on its branch report there. GitHub also lists the
   pull request's own runs as awaiting approval; those can be ignored.
   GitHub pauses scheduled workflows after 60 days without activity in the
   repository: re-enable Sync content in Actions if the nightly run stops.
2. **Email to the bot.** Alberto emails the change ("en Green Belt cambia
   las horas a 60"). The bot makes it in the Doc or the Sheet, so they stay
   the source of truth, and runs the sync. When the change cannot wait for
   that (a typo on a live page), the bot opens a pull request that edits
   `content/` directly and makes the same edit in the Doc or the Sheet;
   otherwise the next sync reverts it.
3. **A pull request by hand**, for anything structural (a new page, a new
   section): the files above plus the page's route. Update the Doc to match.

The English pages (`content/en/`) have no Doc: the sync never touches them.
When a Spanish page changes, its English twin changes in the same pull
request, a sync's included. CI fails one whose English page lacks a Spanish
section or link (`src/content/load.test.ts`), and the build fails a page
with no English twin or a fixed section without its English heading
(`content/sources.json` `en`).

Class dates are listed through their last day in Monterrey and drop off at
the next build after it. The calendar lists every upcoming date and
/entrenamiento the next one; with none, the calendar, /entrenamiento and each
program page show "Próximas fechas: contáctanos".

## The Docs

One Google Doc per page, its id in `content/sources.json` (`docs`).

- **Título** (Title style): the page title.
- **Subtítulo** (Subtitle style): the description for search engines and
  previews, 160 characters at most.
- **Encabezado 2**: a section. A page's `##` sections are fixed: the Doc must
  have every heading `content/sources.json` lists for it, with the same words
  (accents and capitals aside). Renaming a section is a code change.
- **Encabezado 3 and 4**: sub-headings inside a section.
- **Inicio** is laid out block by block, so its shape is fixed too: two
  paragraphs (the hero's line, then the statement), then three Encabezado 3
  methods with a paragraph each (one per photo tile, with no Encabezado 2
  over them, as on the MX site), and in each section after them an
  Encabezado 3 with a paragraph and a link to a page of the site (a card
  and its button). A fourth method needs a photo first: ask for it.
- A section that is only a bulleted list of figures, each in **bold** before
  its label (`**1,500+** participantes`), shows as big numerals: on Quiénes
  somos, and on Entrenamiento after Modalidades. Entrenamiento's own
  counters live in `content/stats.json`: the MX page gives them no heading.
- Bullets and numbered lists (one nested level), **bold**, *italic* and links.
  A link to leanmethods.com.mx becomes a link to the same page here, and an
  old WordPress address copied from the live site (such as
  `/green-belt-detalle/`) becomes a link to the page that replaced it, the one
  its redirect goes to.
- Not supported: tables (the program table is
  `content/program-matrix.json`), images, other heading styles. Long dashes
  become a hyphen, and a line break inside a paragraph (Shift+Enter) becomes
  a space: press Enter for a new paragraph. No email addresses or phone
  numbers in the text.

## The Sheet

"Lean Methods México · Programas y fechas". The **Léeme** tab explains it in
Spanish. The first row of each tab holds the column names.

| Tab | Columns | Rules |
| --- | --- | --- |
| **Programas** | `slug, programa, horas, modalidades, módulos` (`resumen` and `fuente` are ignored: a card's summary comes from the program's page) | `horas` and `módulos` whole numbers; `modalidades` "En línea", "Presencial" or "Híbrido", several joined by "o" or commas |
| **Fechas** | `programa, horas, formato, inicio, fin, ciudad, modalidad, estado` (`notas` is ignored) | `programa` a name or slug from Programas; `inicio` and `fin` Sheet dates or `YYYY-MM-DD`; `estado` "pasada" or "cancelada" hides the row; `ciudad` empty for online |
| **Testimonios** | `nombre, puesto, empresa, texto, foto_url, permiso` | Only `permiso = sí` rows are published; the others never leave the Sheet. `foto_url` must be a direct link to a JPEG, PNG or WebP under 1.5 MB (it is copied to `public/testimonios`); without it the initials show. A withdrawn permission removes the text and the photo at the next sync, but a photo once published stays in the public repo's git history |

## What fails a sync or a build

- A Doc missing a fixed heading, or without its Title or Subtitle.
- An Inicio Doc whose shape its page cannot show (above).
- A Sheet tab missing a column, a date that is not a date, a modality it does
  not know, a program that is not in Programas.
- A description over 160 characters, a link to a page that does not exist,
  a WordPress shortcode, raw HTML, an email address or a phone number.

The message names where to fix it, for example
`Doc "Inicio" (https://docs.google.com/document/d/…/edit): missing the section heading "## Solucionamos contigo"`.

## Setup

One time, by Eddy. Until the key exists, the sync logs
`skipped: no GOOGLE_SERVICE_ACCOUNT_JSON`, notes it in the job summary and
ends green.

1. In a Google Cloud project, enable the **Google Docs API** and the
   **Google Sheets API**, create a service account and a JSON key.
2. Store the key as the repository secret `GOOGLE_SERVICE_ACCOUNT_JSON`.
3. Share the Sheet and every page's Doc with the service account's email,
   as **Viewer**; share them with Alberto as **Editor**.
4. Create one Doc per page with its Title, Subtitle and the fixed Heading 2
   sections (start from the page's `content/es/<page>.md`), and put each Doc
   id in `content/sources.json` under `docs`. A page without a Doc keeps its
   committed text and its `docs` key, `null` (the build fails on a page with
   no key), and /admin lists it as "(Google Doc pendiente)".
5. In Settings, Actions, General, Workflow permissions, check **Allow GitHub
   Actions to create and approve pull requests**: the sync opens its pull
   request with the workflow's own token (no personal token), then starts CI
   and the preview on it.

Run the sync locally (writes `content/`):

```bash
GOOGLE_SERVICE_ACCOUNT_JSON="$(cat key.json)" node scripts/sync-content.ts
```
