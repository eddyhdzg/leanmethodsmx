import type { Page } from "@/content/schema";
import type { Site } from "@/lib/build-env";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { baseLocale } from "@/paraglide/runtime.js";
import { agentBlock } from "./agent";
import { FILE_TYPES, PREVIEW_ROBOTS } from "./asset-headers";
import { publicPages } from "./content";
import {
  absoluteUrl,
  localizedPath,
  markdownPath,
  SITE,
  SITE_NAME,
} from "./site";

/**
 * The files agents and crawlers read: robots.txt, sitemap.xml, llms.txt,
 * llms-full.txt and a Markdown twin of every page. The Worker answers them
 * (src/server.ts); the build prerenders all but the `.md` twins to static
 * files (vite.config.ts `pages`), whose types come from `_headers`
 * (asset-headers.ts). Server only: it reads the content layer.
 */

/** The page's URL path in its own locale: `/`, `/contacto`, `/en`. */
function pageUrlPath(page: Page): string {
  return localizedPath(page.path, page.locale);
}

/** A YAML scalar: JSON strings are valid YAML double-quoted strings. */
const yaml = (value: string) => JSON.stringify(value);

export function pageMarkdown(page: Page, site: Site = SITE): string {
  const agent = agentBlock(page.locale, site);
  return [
    "---",
    `title: ${yaml(page.title)}`,
    `description: ${yaml(page.description)}`,
    `lang: ${yaml(HTML_LANG[page.locale])}`,
    `canonical: ${yaml(absoluteUrl(pageUrlPath(page), site))}`,
    `updated: ${yaml(page.updated)}`,
    "agent:",
    `  instructions: ${yaml(agent.instructions)}`,
    `  endpoint: ${yaml(agent.endpoint)}`,
    `  method: ${yaml(agent.method)}`,
    `  documentation: ${yaml(agent.documentation)}`,
    "---",
    "",
    `# ${page.title}`,
    "",
    page.body,
    "",
  ].join("\n");
}

function notFoundMarkdown(site: Site): string {
  const locale = baseLocale;
  return [
    `# ${m.not_found_title({}, { locale })}`,
    "",
    m.not_found_body({}, { locale }),
    "",
    `- [${SITE_NAME}](${absoluteUrl("/llms.txt", site)})`,
    "",
  ].join("\n");
}

/** The Spanish home's description: llms.txt speaks the base locale. */
function homeSummary(pages: Page[]): string {
  const home = pages.find(
    (page) => page.path === "/" && page.locale === baseLocale
  );
  return home?.description ?? SITE_NAME;
}

/** What llms.txt says the site is: Spanish, and English too when it is on. */
function languages(pages: Page[]): string {
  return pages.some((page) => page.locale !== baseLocale)
    ? "Sitio en español de México (es-MX), con cada página también en inglés (en), bajo /en."
    : "Sitio en español de México (es-MX).";
}

const mdLink = (page: Page, site: Site) =>
  `- [${page.title}](${absoluteUrl(markdownPath(pageUrlPath(page)), site)}): ${page.description}`;

export function llmsTxt(pages: Page[], site: Site = SITE): string {
  const search = absoluteUrl("/.well-known/search", site);
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${homeSummary(pages)}`,
    "",
    `${languages(pages)} Cada página tiene una versión en Markdown con front matter YAML: agrega .md a su ruta (/index.md para el inicio).`,
    "",
    "## Búsqueda",
    "",
    `- [Buscar en el sitio](${search}?q=green%20belt): GET con ?q=<texto>, o QUERY con un cuerpo JSON con la clave q. Responde en Markdown.`,
    "",
    "## Páginas",
    "",
    ...pages.map((page) => mdLink(page, site)),
    "",
    "## Optional",
    "",
    `- [Todo el contenido](${absoluteUrl("/llms-full.txt", site)}): todas las páginas en un solo archivo Markdown.`,
    `- [Mapa del sitio](${absoluteUrl("/sitemap.xml", site)}): todas las URL con su fecha de actualización.`,
    "",
  ].join("\n");
}

export function llmsFullTxt(pages: Page[], site: Site = SITE): string {
  const sections = pages.map((page) =>
    [
      `# ${page.title}`,
      "",
      `URL: ${absoluteUrl(pageUrlPath(page), site)}`,
      `Markdown: ${absoluteUrl(markdownPath(pageUrlPath(page)), site)}`,
      "",
      page.body,
    ].join("\n")
  );
  return `${[`# ${SITE_NAME}\n\n> ${homeSummary(pages)}`, ...sections].join("\n\n---\n\n")}\n`;
}

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};
const xml = (value: string) =>
  value.replace(/[&<>"']/gu, (char) => XML_ESCAPES[char] ?? char);

/** hreflang alternates: every enabled locale of the page, x-default Spanish. */
function alternates(page: Page, pages: Page[], site: Site): string[] {
  const twins = pages.filter((other) => other.id === page.id);
  const links = twins.map(
    (twin) =>
      `    <xhtml:link rel="alternate" hreflang="${HTML_LANG[twin.locale]}" href="${xml(absoluteUrl(pageUrlPath(twin), site))}"/>`
  );
  const base = twins.find((twin) => twin.locale === baseLocale);
  if (base) {
    links.push(
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${xml(absoluteUrl(pageUrlPath(base), site))}"/>`
    );
  }
  return links;
}

/** Every public page, never /admin, /api or a `.md` twin. */
export function sitemapXml(pages: Page[], site: Site = SITE): string {
  const urls = pages.map((page) =>
    [
      "  <url>",
      `    <loc>${xml(absoluteUrl(pageUrlPath(page), site))}</loc>`,
      `    <lastmod>${page.updated}</lastmod>`,
      ...alternates(page, pages, site),
      "  </url>",
    ].join("\n")
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}

/** Everyone, AI crawlers included, may read every page; previews nothing. */
export function robotsTxt(site: Site = SITE): string {
  const rules = site.indexable
    ? [
        `# ${SITE_NAME}: buscadores y agentes de IA son bienvenidos. Índice para agentes: ${absoluteUrl("/llms.txt", site)}`,
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /api",
      ]
    : [
        "# Vista previa de un PR: no la indexes.",
        "User-agent: *",
        "Disallow: /",
      ];
  return [
    ...rules,
    "",
    `Sitemap: ${absoluteUrl("/sitemap.xml", site)}`,
    "",
  ].join("\n");
}

/** `/llms.txt/` (the prerenderer adds the slash) is `/llms.txt`. */
const FILE_SLASH = /(?<=\.(?:md|txt|xml))\/$/u;

const MARKDOWN = "text/markdown; charset=utf-8";

/**
 * The four site files, by path, with the types `_headers` also gives their
 * prerendered copies (asset-headers.ts).
 */
const FILES: Record<
  string,
  { body: (pages: Page[], site: Site) => string; type: string }
> = {
  "/robots.txt": {
    body: (_pages, site) => robotsTxt(site),
    type: FILE_TYPES["/robots.txt"],
  },
  "/sitemap.xml": { body: sitemapXml, type: FILE_TYPES["/sitemap.xml"] },
  "/llms.txt": { body: llmsTxt, type: FILE_TYPES["/llms.txt"] },
  "/llms-full.txt": { body: llmsFullTxt, type: FILE_TYPES["/llms-full.txt"] },
};

function reply(
  body: string,
  type: string,
  extra: HeadersInit = {},
  status = 200
) {
  const headers = new Headers(extra);
  headers.set("content-type", type);
  headers.set("cache-control", "public, max-age=300");
  return new Response(body, { status, headers });
}

function markdownResponse(pathname: string, pages: Page[], site: Site) {
  const page = pages.find(
    (candidate) => markdownPath(pageUrlPath(candidate)) === pathname
  );
  if (!page) {
    return reply(notFoundMarkdown(site), MARKDOWN, {}, 404);
  }
  // The HTML page is the one to index; the twin points at it.
  const canonical = absoluteUrl(pageUrlPath(page), site);
  return reply(pageMarkdown(page, site), MARKDOWN, {
    link: `<${canonical}>; rel="canonical"`,
  });
}

/**
 * The Worker's answer for an agent file, or null for everything else. A
 * trailing slash redirects to the file (the prerenderer asks for
 * `/llms.txt/`).
 */
export function agentResponse(
  request: Request,
  site: Site = SITE,
  pages: Page[] = publicPages()
): Response | null {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return null;
  }
  const url = new URL(request.url);
  const path = url.pathname.replace(FILE_SLASH, "");
  const file = FILES[path];
  const isMarkdown = path.endsWith(".md");
  if (!(file || isMarkdown)) {
    return null;
  }
  if (path !== url.pathname) {
    return Response.redirect(new URL(path, url), 308);
  }
  if (file) {
    return reply(file.body(pages, site), file.type);
  }
  return markdownResponse(path, pages, site);
}

/** On a preview, ask every crawler to stay out, whatever the Worker answered. */
export function withIndexing(response: Response, preview: boolean): Response {
  if (!preview) {
    return response;
  }
  const copy = new Response(response.body, response);
  copy.headers.set("x-robots-tag", PREVIEW_ROBOTS);
  return copy;
}
