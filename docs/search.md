# Search

One index, two ways in (brief 03):

|                       | For    | What                                                                                                                                                              |
| --------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The palette           | people | ⌘K, Ctrl+K or `/` on any page, or a search button (header, mobile menu, 404 page). Groups (Páginas, Programas, Próximas fechas) in the order of their best hit, so the first row is the ranking's first, then Acciones                         |
| `/.well-known/search` | agents | `GET ?q=` or HTTP `QUERY` (a JSON `{"q": "..."}`, form or plain text body). Markdown in the shape of Cloudflare's Search for Agents                               |

## The index

- Built inside `vite build` (and `vite dev`) by [`scripts/build-search-index.ts`](../scripts/build-search-index.ts) from brief 02's content layer, `readContent()` in `src/content/read-content.ts`: every page (title, `##` headings, summary, URL), every program (name, hours, modalities, summary) and the cohorts still upcoming at build time (program, dates, modality, city). A program with a page of its own stands for that page: one result, under Programas, that also matches the page's headings and summary.
- One JSON per locale: `/search/es.json`, and `/search/en.json` with `FEATURE_EN`. The Worker gets the same object as `virtual:search-index`.
- The matched text is normalized (lowercase, NFD with the diacritics stripped, [`src/lib/search/normalize.ts`](../src/lib/search/normalize.ts)), so `planeacion` finds "Planeación estratégica".
- Ranking ([`src/lib/search/score.ts`](../src/lib/search/score.ts)): a word in the title weighs 3, in a heading 2, anywhere else 1, and the start of a word counts three quarters. Every query word must match, unless no result has them all. A cohort drops out the day after its last class in Monterrey, even from an index built before.
- `/admin`, `/api` and everything under them are never indexed and never returned (`isPublicPath`), tested on both sides.
- The program table (`content/program-matrix.json`, brief 09) is an entry of its own, "Programas: qué fases cubre cada certificación", leading to ¿Qué programa elegir?: each program's covered phases are its text, so `upgrade`, `yellow belt lean` and `matriz` find it.
- Budget: under 30 KB gzipped per locale, asserted by a unit test on the real content.

## The palette

- [`search-launcher.tsx`](../src/components/search/search-launcher.tsx), in the header, listens for the keys and for clicks on any `[data-command-trigger]`. `/` is ignored while focus is in a text field.
- The palette ([`command-palette.tsx`](../src/components/search/command-palette.tsx), cmdk inside the shadcn `CommandDialog`) is its own chunk: it and the index load on the first open, never with the page, and the index is cached for the page view.
- Arrows move, Enter opens the selected result, Esc closes, and focus goes back to what opened it.
- Acciones: Contactar, Cambiar idioma (with `FEATURE_EN`), Tema claro or Tema oscuro, and Copiar correo once the site has a public email.

## The agent endpoint

```bash
curl "https://leanmethodsmx.eddyhdzg.workers.dev/.well-known/search?q=black%20belt"
curl -X QUERY https://leanmethodsmx.eddyhdzg.workers.dev/.well-known/search \
  -H 'content-type: application/json' --data '{"q": "calendario"}'
```

The answer is `text/markdown` with `Cache-Control: public, max-age=300`:

```markdown
# Search results for: "black belt"

## /entrenamiento/black-belt.md (score: 1.000)

**Black Belt**

Its hours and modalities, then its summary.
```

The top 10, one section per page (the `.md` twins are brief 06's). `QUERY` takes JSON `{"q"}`, a form with `q=`, or plain text, which a bare `curl --data 'black belt'` sends as a form. A missing or blank `q` is a Markdown 400, a body over 2 KB a 413, any other method a 405.

Discovery: every page's head carries `agent:instructions`, `agent:endpoint`, `agent:method` and `agent:documentation`. The endpoint is the absolute URL of the host the build serves (`siteFor` in `src/lib/build-env.ts`): production, or a PR preview's own host. With `FEATURE_EN`, English pages name `/en/.well-known/search`, which answers from the English index. Brief 06 puts the same block in each `.md` twin and in llms.txt.

## At the domain move (M4)

1. In the zone's dashboard, turn on Markdown for Agents (Agent Readiness) and Cloudflare's Search for Agents.
2. Check that `https://leanmethods.com.mx/.well-known/search?q=black%20belt` answers from Cloudflare, in the same shape.
3. Delete our route, `src/routes/[.]well-known/search.ts`, with [`src/server/agent-search.ts`](../src/server/agent-search.ts) and its test. The palette and the `agent:*` tags stay.
4. Optional: an AI Search instance over the site, with its public MCP endpoint (`/mcp`) listed in llms.txt.
