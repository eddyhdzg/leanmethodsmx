import { contentPages, programMatrix } from "@/content/bundled";
import { MATRIX_PAGES, matrixMarkdown } from "@/content/program-matrix";
import type { Page } from "@/content/schema";
import { isLocaleEnabled } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { localizedPath } from "./site";

/**
 * The pages the agent files and the sitemap list: `content/` as the build
 * validated it (src/content/bundled.ts). Server only: the content layer
 * parses with Zod, which must stay out of the client bundle.
 */

/** A link to a page of this site in Markdown: `](/entrenamiento#x)`. */
const SITE_LINK = /\]\((?<href>\/[^\s)]*)\)/gu;

/**
 * The text names its links by their Spanish paths (the loader checks
 * them), which the HTML puts in the page's language as it renders
 * (markdown.tsx). Agents read the Markdown: an English twin links
 * `/en/training`, not `/entrenamiento`. Anchors are the same in both.
 */
function withLocalLinks(page: Page): Page {
  const body = page.body.replace(
    SITE_LINK,
    (_link, href: string) => `](${localizedPath(href, page.locale)})`
  );
  return { ...page, body };
}

/**
 * A page's text as agents read it: its Markdown, its links in its own
 * language, then, on a page that draws the program table, that table as
 * GFM (the Markdown subset has no tables, so it is written from
 * content/program-matrix.json, not a Doc).
 */
function forAgents(source: Page): Page {
  const page = withLocalLinks(source);
  if (!MATRIX_PAGES.has(page.id)) {
    return page;
  }
  const locale = { locale: page.locale };
  const table = matrixMarkdown(
    programMatrix(page.locale),
    m.matrix_caption({}, locale),
    {
      covered: m.matrix_included({}, locale),
      missing: m.matrix_not_included({}, locale),
    },
    { level: m.matrix_level({}, locale), phase: m.matrix_phase({}, locale) }
  );
  return { ...page, body: `${page.body.trimEnd()}\n\n${table}\n` };
}

/** Every public page in an enabled locale. Never /admin or /api. */
export function publicPages(): Page[] {
  return contentPages()
    .filter((page) => isLocaleEnabled(page.locale))
    .map(forAgents);
}
