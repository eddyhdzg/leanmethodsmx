/**
 * Checks the prerendered build output for the SEO and agent-readiness
 * contract (brief 06): per-page head tags, OG cards, JSON-LD (the schema.org
 * context, the types src/lib/seo/jsonld.ts emits with their required
 * properties, URLs on this site), robots.txt, sitemap.xml, llms.txt (the
 * llmstxt.org layout), the search index, _headers (the agent files' types,
 * noindex on previews), gzipped JS per page (fails over JS_GATE, logs the
 * 120 KiB target), gzipped HTML per page (logs the pages past Lighthouse's
 * first round trip), and that the build-only fontkit, sharp and imagetools
 * ship nowhere.
 *
 * Usage: node scripts/check-seo.ts [assetsDir]
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";
import { englishPath } from "../src/i18n/url-patterns.ts";
import type { Site } from "../src/lib/build-env.ts";
import { parseBuildEnv, siteFor } from "../src/lib/build-env.ts";
import { isSearchIndex } from "../src/lib/search/score.ts";
import { FILE_TYPES } from "../src/lib/seo/asset-headers.ts";

/**
 * Gzipped JS per content page. The gate fails the build; the target is brief
 * 06's goal, logged beside each page's size. Brief 02's 15 pages measured 150
 * to 163 KiB; one initial chunk (vite.config.ts), the lazy page fetch,
 * buttonVariants apart from Base UI's Button and the lead form loaded near
 * the viewport (lazy-lead-form.tsx) brought them to 136 to 140 KiB (Nov 29
 * 2026). The gate stays at 150 KiB.
 */
const JS_GATE = 153_600;
const JS_TARGET = 122_880;

/**
 * Lighthouse's slow 4G sends 14,600 bytes in a connection's first round trip
 * (ten 1,460-byte segments), response headers included: an HTML page past it
 * waits 150 ms more before its stylesheet starts, LCP and FCP both (AGENTS.md
 * landmines). Logged, not failed: a page's own words decide its size. About
 * 400 bytes go to the headers.
 */
const HTML_WINDOW = 14_600 - 400;

/**
 * Packages that run only at build time (scripts/og-images.ts) and must never
 * reach the Worker or a browser. Each marker is a string literal that
 * survives minification: sharp's loader names its `@img/sharp-*` binaries,
 * and fontkit's cmap reader carries this TODO.
 */
const BUILD_ONLY = [
  { name: "sharp", marker: "@img/sharp-" },
  { name: "fontkit", marker: "TODO: cmap format 14" },
];
// Sourcemap sources: also vite-imagetools and its runtime, imagetools-core,
// which turn `?picture` imports into AVIF and WebP at build time.
const BUILD_ONLY_SOURCE_RE =
  /(?:^|\/)node_modules\/(?:\.pnpm\/)?(?<name>sharp|fontkit|imagetools-core|vite-imagetools)[@/]/u;
const PNG_SIGNATURE = "89504e470d0a1a0a";

type Attrs = Partial<Record<string, string>>;

const ENTITY_RE = /&(?<code>#x[\da-f]+|#\d+|[a-z]+);/giu;
const ATTR_RE = /(?<name>[\w:-]+)\s*=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)')/gu;
const SPACE_RE = /\s+/u;
const TITLE_RE = /<title\b[^>]*>(?<text>[\s\S]*?)<\/title>/iu;
const HTML_EXT_RE = /\.html$/u;
const JSON_LD_RE =
  /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>(?<json>[\s\S]*?)<\/script>/giu;
const NOINDEX_RE = /\bnoindex\b/iu;
const NEWLINE_RE = /\r?\n/u;
const URLSET_RE = /<urlset\b[^>]*>/u;
const URL_RE = /<url>(?<body>[\s\S]*?)<\/url>/gu;
const LOC_RE = /<loc>(?<loc>[^<]*)<\/loc>/u;
const LASTMOD_RE = /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/u;
const PRIVATE_RE = /\/admin|\/api|\.md\b/u;
const HEADER_NOINDEX_RE = /X-Robots-Tag:\s*noindex/iu;
const INDENTED_RE = /^\s/u;
const SUMMARY_RE = /^> \S/u;
const LLMS_LINK_RE = /^- \[[^\]]+\]\((?<url>[^\s)]+)\)(?:: \S.*)?$/u;
// English pages (FEATURE_EN) live under /en, indexed in search/en.json.
const ENGLISH_RE = /^\/en(?:\/|$)/u;

const SCHEMA_ORG = "https://schema.org";

/**
 * Every @type src/lib/seo/jsonld.ts emits, with the properties it needs:
 * schema.org's and Google's required fields, as jsonld.ts sets them.
 */
const LD_REQUIRED: Record<string, readonly string[]> = {
  Organization: ["name", "url"],
  ProfessionalService: ["name", "url", "address"],
  PostalAddress: ["addressCountry"],
  ContactPoint: ["contactType"],
  BreadcrumbList: ["itemListElement"],
  ListItem: ["position", "name", "item"],
  Course: ["name", "description", "provider", "offers", "hasCourseInstance"],
  CourseInstance: ["courseMode", "courseWorkload"],
  Offer: ["category"],
  Event: [
    "name",
    "startDate",
    "endDate",
    "eventAttendanceMode",
    "eventStatus",
    "location",
    "organizer",
  ],
  Place: ["name", "address"],
  VirtualLocation: ["url"],
};
/** A root Organization is the site's own, logo included; nested ones refer. */
const LD_ROOT_REQUIRED: Record<string, readonly string[]> = {
  Organization: ["logo"],
};
/** Properties holding URLs: absolute https, on this site or LD_EXTERNAL. */
const LD_URL_KEYS = new Set(["@id", "url", "item", "logo", "image", "sameAs"]);
/** The one host jsonld.ts links off the site: WhatsApp click-to-chat. */
const LD_EXTERNAL = new Set(["wa.me"]);

interface Page {
  canonical: string | null;
  file: string;
  html: string;
  path: string;
}

const failures: string[] = [];
const fail = (where: string, message: string): void => {
  failures.push(`${where}: ${message}`);
};

const ENTITIES: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"',
};

function decode(value: string): string {
  return value.replace(ENTITY_RE, (whole, code: string) => {
    if (code.startsWith("#x") || code.startsWith("#X")) {
      return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
    }
    if (code.startsWith("#")) {
      return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

function parseAttrs(tag: string): Attrs {
  const attrs: Attrs = {};
  for (const match of tag.matchAll(ATTR_RE)) {
    const { name = "", dq, sq } = match.groups ?? {};
    attrs[name.toLowerCase()] = decode(dq ?? sq ?? "");
  }
  return attrs;
}

function tags(html: string, name: string): Attrs[] {
  const pattern = new RegExp(`<${name}\\b[^>]*>`, "giu");
  return [...html.matchAll(pattern)].map((match) => parseAttrs(match[0]));
}

function metaValues(html: string, key: string): string[] {
  return tags(html, "meta")
    .filter((attrs) => attrs.name === key || attrs.property === key)
    .map((attrs) => attrs.content ?? "");
}

function meta(html: string, key: string): string | null {
  return metaValues(html, key)[0] || null;
}

function linksWithRel(html: string, rel: string): Attrs[] {
  return tags(html, "link").filter((attrs) =>
    (attrs.rel ?? "").toLowerCase().split(SPACE_RE).includes(rel)
  );
}

function titleOf(html: string): string | null {
  const match = TITLE_RE.exec(html);
  return match ? decode(match.groups?.text ?? "").trim() || null : null;
}

function markdownPath(urlPath: string): string {
  return urlPath.endsWith("/") ? `${urlPath}index.md` : `${urlPath}.md`;
}

function urlPathFor(file: string): string {
  const path = `/${file.split(sep).join("/").replace(HTML_EXT_RE, "")}`;
  if (path === "/index") {
    return "/";
  }
  return path.endsWith("/index") ? path.slice(0, -"index".length) : path;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function readText(dir: string, name: string): string | null {
  const file = join(dir, name);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function pngSize(file: string): { height: number; width: number } | null {
  const bytes = readFileSync(file);
  if (
    bytes.length < 24 ||
    bytes.subarray(0, 8).toString("hex") !== PNG_SIGNATURE
  ) {
    return null;
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function checkOgImage(page: Page, site: Site, dir: string): void {
  const where = page.file;
  const image = meta(page.html, "og:image");
  if (!image?.startsWith(`${site.url}/`)) {
    fail(
      where,
      `og:image ${image ?? "missing"} is not absolute on ${site.url}`
    );
    return;
  }
  const file = join(dir, decodeURIComponent(image.slice(site.url.length)));
  if (existsSync(file)) {
    const size = pngSize(file);
    if (size?.width !== 1200 || size.height !== 630) {
      fail(where, `og:image ${relative(dir, file)} is not a 1200x630 PNG`);
    }
  } else {
    fail(where, `og:image file ${relative(dir, file)} is missing`);
  }
  if (meta(page.html, "og:image:width") !== "1200") {
    fail(where, "og:image:width is not 1200");
  }
  if (meta(page.html, "og:image:height") !== "630") {
    fail(where, "og:image:height is not 630");
  }
  if (meta(page.html, "twitter:card") !== "summary_large_image") {
    fail(where, "twitter:card is not summary_large_image");
  }
  if (meta(page.html, "twitter:image") !== image) {
    fail(where, "twitter:image differs from og:image");
  }
}

function checkCanonical(page: Page, site: Site): void {
  const canonicals = linksWithRel(page.html, "canonical");
  const expected = site.url + page.path;
  page.canonical = canonicals[0]?.href ?? null;
  if (canonicals.length !== 1) {
    fail(page.file, `expected one canonical, found ${canonicals.length}`);
  } else if (page.canonical !== expected) {
    fail(page.file, `canonical ${page.canonical} is not ${expected}`);
  }
  if (meta(page.html, "og:url") !== page.canonical) {
    fail(page.file, "og:url differs from the canonical");
  }
}

function checkAlternates(page: Page, site: Site): void {
  const alternates = linksWithRel(page.html, "alternate");
  const md = site.url + markdownPath(page.path);
  const hasMd = alternates.some(
    (attrs) => attrs.type === "text/markdown" && attrs.href === md
  );
  if (!hasMd) {
    fail(page.file, `no text/markdown alternate for ${md}`);
  }
  if (!alternates.some((attrs) => attrs.hreflang === "x-default")) {
    fail(page.file, "hreflang alternates lack x-default");
  }
}

/** `{ value }` when `text` is JSON, else null. */
function parseJson(text: string): { value: unknown } | null {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return null;
  }
}

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Set and not empty. A null is reported where it sits (checkLdValue). */
function isPresent(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  return value !== undefined && value !== "";
}

/** Where a JSON-LD node is checked from: its page and that page's URL. */
interface LdScope {
  canonical: string;
  file: string;
  site: Site;
}

/** Why a URL-valued property is wrong, or null when it is fine. */
function ldUrlProblem(value: unknown, site: Site): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) {
    return `${JSON.stringify(value)} is not an absolute URL`;
  }
  const url = new URL(value);
  if (url.protocol !== "https:") {
    return `${value} is not https`;
  }
  const own = url.origin === new URL(site.url).origin;
  return own || LD_EXTERNAL.has(url.host)
    ? null
    : `${value} is not on ${site.url}`;
}

/** A root node's name in messages: its @type, else where it sits. */
function ldLabel(node: unknown, fallback: string): string {
  const type = isRecord(node) ? node["@type"] : undefined;
  return typeof type === "string" ? type : fallback;
}

/**
 * One property value: never null (a city-less Place would say `"name":
 * null`), a URL where one belongs, and an object checked as a node.
 */
function checkLdValue(
  scope: LdScope,
  key: string,
  value: unknown,
  where: string
): void {
  if (value === null) {
    fail(scope.file, `JSON-LD ${where} is null`);
  } else if (LD_URL_KEYS.has(key)) {
    const problem = ldUrlProblem(value, scope.site);
    if (problem) {
      fail(scope.file, `JSON-LD ${where} ${problem}`);
    }
  } else if (typeof value === "object") {
    checkLdNode(scope, value, where, false);
  }
}

/** Every property of a node, each item of an array on its own. */
function checkLdChildren(scope: LdScope, node: Json, at: string): void {
  for (const [key, value] of Object.entries(node)) {
    if (Array.isArray(value)) {
      const items: unknown[] = value;
      for (const [index, item] of items.entries()) {
        checkLdValue(scope, key, item, `${at}.${key}[${index}]`);
      }
    } else {
      checkLdValue(scope, key, value, `${at}.${key}`);
    }
  }
}

/** Positions 1 to n in order, each a ListItem, the last one this page. */
function checkBreadcrumbs(scope: LdScope, list: Json, at: string): void {
  const items: unknown[] = Array.isArray(list.itemListElement)
    ? list.itemListElement
    : [];
  for (const [index, item] of items.entries()) {
    const where = `${at}.itemListElement[${index}]`;
    const fields: Json = isRecord(item) ? item : {};
    if (fields["@type"] !== "ListItem") {
      fail(scope.file, `JSON-LD ${where} is not a ListItem`);
    }
    if (fields.position !== index + 1) {
      fail(
        scope.file,
        `JSON-LD ${where} has position ${String(fields.position)}, not ${index + 1}`
      );
    }
  }
  const last = items.at(-1);
  const end = isRecord(last) ? last.item : undefined;
  if (items.length > 0 && end !== scope.canonical) {
    fail(
      scope.file,
      `JSON-LD ${at} ends at ${String(end)}, not the canonical ${scope.canonical}`
    );
  }
}

/** A @type jsonld.ts emits, and every property that type needs. */
function checkLdType(
  scope: LdScope,
  node: Json,
  at: string,
  root: boolean
): void {
  const type = node["@type"];
  const required = typeof type === "string" ? LD_REQUIRED[type] : undefined;
  if (typeof type !== "string" || required === undefined) {
    const problem =
      type === undefined
        ? "has no @type"
        : `@type ${JSON.stringify(type)} is not one jsonld.ts emits`;
    fail(scope.file, `JSON-LD ${at} ${problem}`);
    return;
  }
  const extra = root ? (LD_ROOT_REQUIRED[type] ?? []) : [];
  for (const key of [...required, ...extra]) {
    if (!isPresent(node[key])) {
      fail(scope.file, `JSON-LD ${at} lacks ${key}`);
    }
  }
  if (type === "BreadcrumbList") {
    checkBreadcrumbs(scope, node, at);
  }
}

/** `{ "@id" }` alone: a reference to a node described elsewhere. */
function isReference(node: Json): boolean {
  const keys = Object.keys(node);
  return keys.length === 1 && keys[0] === "@id";
}

/** One node, its type checked unless it only refers, then what it nests. */
function checkLdNode(
  scope: LdScope,
  node: unknown,
  at: string,
  root: boolean
): void {
  if (!isRecord(node)) {
    fail(scope.file, `JSON-LD ${at} is not an object`);
    return;
  }
  if (root || !isReference(node)) {
    checkLdType(scope, node, at, root);
  }
  checkLdChildren(scope, node, at);
}

/** One `application/ld+json` block: schema.org's context, then its nodes. */
function checkLdBlock(scope: LdScope, block: unknown): void {
  if (!isRecord(block)) {
    fail(scope.file, "a JSON-LD block is not an object");
    return;
  }
  if (block["@context"] !== SCHEMA_ORG) {
    fail(
      scope.file,
      `JSON-LD @context ${JSON.stringify(block["@context"])} is not ${SCHEMA_ORG}`
    );
  }
  const graph = block["@graph"];
  if (graph === undefined) {
    checkLdNode(scope, block, ldLabel(block, "block"), true);
  } else if (Array.isArray(graph)) {
    for (const [index, node] of graph.entries()) {
      checkLdNode(scope, node, ldLabel(node, `@graph[${index}]`), true);
    }
  } else {
    fail(scope.file, "JSON-LD @graph is not an array");
  }
}

function checkJsonLd(page: Page, site: Site): void {
  const scope = { file: page.file, site, canonical: site.url + page.path };
  let organization = false;
  for (const block of page.html.matchAll(JSON_LD_RE)) {
    const parsed = parseJson(block.groups?.json ?? "");
    if (parsed === null) {
      fail(page.file, "an application/ld+json block is not valid JSON");
    } else {
      organization ||= hasType(parsed.value, "Organization");
      checkLdBlock(scope, parsed.value);
    }
  }
  if (!organization) {
    fail(page.file, "no JSON-LD block contains an Organization");
  }
}

function hasType(node: unknown, type: string): boolean {
  if (Array.isArray(node)) {
    return node.some((item) => hasType(item, type));
  }
  if (typeof node !== "object" || node === null) {
    return false;
  }
  const value: unknown = Reflect.get(node, "@type");
  const types = Array.isArray(value) ? value : [value];
  return types.includes(type) || hasType(Reflect.get(node, "@graph"), type);
}

function checkPage(page: Page, site: Site, dir: string): void {
  if (!titleOf(page.html)) {
    fail(page.file, "missing or empty <title>");
  }
  for (const key of [
    "description",
    "og:title",
    "og:description",
    "og:type",
    "og:site_name",
  ]) {
    if (!meta(page.html, key)) {
      fail(page.file, `missing ${key}`);
    }
  }
  checkCanonical(page, site);
  checkOgImage(page, site, dir);
  checkAlternates(page, site);
  const noindex = metaValues(page.html, "robots").some((value) =>
    NOINDEX_RE.test(value)
  );
  if (noindex === site.indexable) {
    fail(
      page.file,
      site.indexable
        ? "production page has noindex"
        : "preview page lacks noindex"
    );
  }
  checkJsonLd(page, site);
}

function checkDuplicates(
  pages: Page[],
  label: string,
  pick: (html: string) => string | null
): void {
  const seen = new Map<string, string>();
  for (const page of pages) {
    const value = pick(page.html);
    if (!value) {
      continue;
    }
    const other = seen.get(value);
    if (other) {
      fail(page.file, `duplicate ${label} (also on ${other})`);
    }
    seen.set(value, page.file);
  }
}

function checkRobots(dir: string, site: Site): void {
  const robots = readText(dir, "robots.txt");
  if (robots === null) {
    fail("robots.txt", "missing");
    return;
  }
  const lines = robots.split(NEWLINE_RE).map((line) => line.trim());
  if (!lines.includes(`Sitemap: ${site.url}/sitemap.xml`)) {
    fail("robots.txt", `no line "Sitemap: ${site.url}/sitemap.xml"`);
  }
  const disallowAll = lines.includes("Disallow: /");
  if (site.indexable && (!lines.includes("Allow: /") || disallowAll)) {
    fail("robots.txt", "production needs Allow: / and no Disallow: /");
  }
  if (!(site.indexable || disallowAll)) {
    fail("robots.txt", "preview needs Disallow: /");
  }
}

function checkSitemap(dir: string, site: Site, pages: Page[]): void {
  const xml = readText(dir, "sitemap.xml");
  if (xml === null) {
    fail("sitemap.xml", "missing");
    return;
  }
  const urlset = URLSET_RE.exec(xml)?.[0] ?? "";
  if (
    !(
      urlset.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"') &&
      urlset.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    )
  ) {
    fail("sitemap.xml", "urlset lacks the sitemap 0.9 or xhtml namespace");
  }
  const urls = [...xml.matchAll(URL_RE)].map(
    (match) => match.groups?.body ?? ""
  );
  const locs = urls.map((url) =>
    decode(LOC_RE.exec(url)?.groups?.loc ?? "").trim()
  );
  for (const [index, url] of urls.entries()) {
    if (!LASTMOD_RE.test(url)) {
      fail(
        "sitemap.xml",
        `<url> ${locs[index] || index} lacks <lastmod>YYYY-MM-DD`
      );
    }
  }
  for (const loc of locs) {
    if (PRIVATE_RE.test(loc)) {
      fail("sitemap.xml", `loc ${loc} must not be listed`);
    }
  }
  compareSets(
    new Set(locs),
    new Set(pages.map((page) => site.url + page.path))
  );
}

function compareSets(locs: Set<string>, canonicals: Set<string>): void {
  for (const loc of locs) {
    if (!canonicals.has(loc)) {
      fail("sitemap.xml", `loc ${loc} is not a page canonical`);
    }
  }
  for (const canonical of canonicals) {
    if (!locs.has(canonical)) {
      fail("sitemap.xml", `page ${canonical} is not listed`);
    }
  }
}

/** A link line: `- [text](absolute URL on this site)`, then `: notes`. */
function checkLlmsLink(line: string, where: string, site: Site): void {
  const url = LLMS_LINK_RE.exec(line)?.groups?.url;
  if (url === undefined) {
    fail(where, `"${line}" is not "- [text](url)", with optional ": notes"`);
  } else if (
    !URL.canParse(url) ||
    new URL(url).origin !== new URL(site.url).origin
  ) {
    fail(where, `${url} is not an absolute URL on ${site.url}`);
  }
}

/**
 * llmstxt.org's layout: `# <site name>`, a `> ` summary, free text, then `## `
 * sections whose every line is a link, `## Optional` (when present) last.
 */
function checkLlmsLayout(llms: string, site: Site, name: string | null): void {
  const lines = llms.split(NEWLINE_RE);
  const h1 = `# ${name ?? "<the home page's og:site_name>"}`;
  if (lines[0] !== h1) {
    fail("llms.txt", `line 1 is "${lines[0]}", not "${h1}"`);
  }
  const summary = lines.slice(1).find((line) => line.trim() !== "");
  if (!SUMMARY_RE.test(summary ?? "")) {
    fail("llms.txt", 'the H1 is not followed by a "> " summary');
  }
  let section: string | null = null;
  for (const [index, line] of lines.entries()) {
    const where = `llms.txt:${index + 1}`;
    if (line.startsWith("## ")) {
      if (section === "## Optional") {
        fail(where, `"${line}" follows "## Optional", which must be last`);
      }
      section = line;
    } else if (section !== null && line.trim() !== "") {
      checkLlmsLink(line, where, site);
    }
  }
}

function checkLlms(dir: string, site: Site, pages: Page[]): void {
  const llms = readText(dir, "llms.txt");
  if (llms === null) {
    fail("llms.txt", "missing");
  } else {
    const home = pages.find((page) => page.path === "/");
    checkLlmsLayout(llms, site, home ? meta(home.html, "og:site_name") : null);
    if (!llms.includes(`${site.url}/.well-known/search`)) {
      fail("llms.txt", `no link to ${site.url}/.well-known/search`);
    }
    for (const page of pages) {
      const md = site.url + markdownPath(page.path);
      if (!llms.includes(`(${md})`)) {
        fail("llms.txt", `missing ${md}`);
      }
    }
  }
  const full = readText(dir, "llms-full.txt");
  if (full === null || Buffer.byteLength(full) < 200) {
    fail("llms-full.txt", "missing or under 200 bytes");
  }
}

/** search/<locale>.json holds exactly `expected`, by Spanish route path. */
function checkIndex(dir: string, locale: string, expected: Set<string>): void {
  const file = `search/${locale}.json`;
  const text = readText(dir, join("search", `${locale}.json`));
  const index = text === null ? null : parseJson(text)?.value;
  if (!isSearchIndex(index) || index.locale !== locale) {
    fail(file, `missing, or not a "${locale}" index (isSearchIndex)`);
    return;
  }
  const indexed = new Set(index.docs.map((doc) => doc.path));
  for (const path of expected) {
    if (!indexed.has(path)) {
      fail(file, `page ${path} is not indexed`);
    }
  }
  for (const path of indexed) {
    if (!expected.has(path)) {
      fail(file, `${path} is not a prerendered page`);
    }
  }
}

/**
 * search/es.json (the palette and /.well-known/search) holds exactly the
 * Spanish pages the build prerendered; with English pages, search/en.json
 * holds exactly theirs (by their Spanish route path, as the index names
 * every page).
 */
function checkSearchIndex(dir: string, pages: Page[]): void {
  const paths = pages.map((page) => page.path);
  const spanish = paths.filter((path) => !ENGLISH_RE.test(path));
  const english = new Set(paths.filter((path) => ENGLISH_RE.test(path)));
  checkIndex(dir, "es", new Set(spanish));
  if (english.size > 0) {
    const twins = spanish.filter((path) =>
      english.has(englishPath(path) ?? "")
    );
    checkIndex(dir, "en", new Set(twins));
  }
}

/** `_headers` rules: an unindented path, then its indented `Name: value`s. */
function headerRules(text: string): { headers: string[][]; path: string }[] {
  const rules: { headers: string[][]; path: string }[] = [];
  for (const line of text.split(NEWLINE_RE)) {
    if (line.trim() === "" || line.trim().startsWith("#")) {
      continue;
    }
    if (INDENTED_RE.test(line)) {
      const [name = "", ...value] = line.split(":");
      rules
        .at(-1)
        ?.headers.push([name.trim().toLowerCase(), value.join(":").trim()]);
    } else {
      rules.push({ path: line.trim(), headers: [] });
    }
  }
  return rules;
}

/** Each agent file gets its FILE_TYPES type, once, from its own rule. */
function checkHeaderTypes(text: string): void {
  const rules = headerRules(text);
  for (const [path, type] of Object.entries(FILE_TYPES)) {
    const types = rules
      .filter((rule) => rule.path === path)
      .flatMap((rule) => rule.headers)
      .filter(([name]) => name === "content-type")
      .map(([, value]) => value);
    if (types.length !== 1 || types[0] !== type) {
      fail(
        "_headers",
        `${path} needs "Content-Type: ${type}", has ${types.join(", ") || "none"}`
      );
    }
  }
}

function checkHeaders(dir: string, site: Site): void {
  const text = readText(dir, "_headers");
  if (text === null) {
    fail("_headers", "missing (scripts/og-images.ts writes it on every build)");
  } else {
    checkHeaderTypes(text);
  }
  const noindex = HEADER_NOINDEX_RE.test(text ?? "");
  if (!(site.indexable || noindex)) {
    fail("_headers", "preview lacks X-Robots-Tag: noindex");
  }
  if (site.indexable && noindex) {
    fail("_headers", "production must not send X-Robots-Tag: noindex");
  }
}

function scriptPaths(html: string, site: Site): string[] {
  const sources = [
    ...tags(html, "script").map((attrs) => attrs.src),
    ...linksWithRel(html, "modulepreload").map((attrs) => attrs.href),
  ];
  const paths = new Set<string>();
  for (const source of sources) {
    const path = source?.startsWith(site.url)
      ? source.slice(site.url.length)
      : source;
    if (path?.startsWith("/assets/") && path.endsWith(".js")) {
      paths.add(path);
    }
  }
  return [...paths];
}

const kib = (bytes: number) => `${(bytes / 1024).toFixed(1)} KiB`;

function checkBudget(dir: string, site: Site, pages: Page[]): void {
  const sizes = new Map<string, number>();
  const gzipped = (path: string) => {
    const cached = sizes.get(path);
    if (cached !== undefined) {
      return cached;
    }
    const file = join(dir, path);
    // Level 6, as Cloudflare gzips on the fly.
    const size = existsSync(file) ? gzipSync(readFileSync(file)).length : 0;
    sizes.set(path, size);
    return size;
  };
  console.log(
    `JS per page, gzip (target ${kib(JS_TARGET)}, gate ${kib(JS_GATE)}):`
  );
  for (const page of pages) {
    const total = scriptPaths(page.html, site).reduce(
      (sum, path) => sum + gzipped(path),
      0
    );
    const note = total > JS_TARGET ? " over target" : "";
    console.log(`  ${page.path}\t${kib(total)}${note}`);
    if (total > JS_GATE) {
      fail(
        page.file,
        `JS is ${kib(total)} gzip, over the ${kib(JS_GATE)} gate`
      );
    }
  }
}

function reportHtml(pages: Page[]): void {
  console.log(
    `HTML per page, gzip (first round trip: ${kib(HTML_WINDOW)} before headers):`
  );
  for (const page of pages) {
    const size = gzipSync(page.html).length;
    const note = size > HTML_WINDOW ? " over: one more round trip" : "";
    console.log(`  ${page.path}\t${kib(size)}${note}`);
  }
}

/** Every file under `dir` with one of `extensions`; none when it is missing. */
function filesIn(dir: string, extensions: string[]): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return walk(dir).filter((file) =>
    extensions.some((extension) => file.endsWith(extension))
  );
}

/** The sources a sourcemap names, or none when it does not parse. */
function mapSources(file: string): string[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (typeof parsed === "object" && parsed !== null && "sources" in parsed) {
      const { sources } = parsed;
      return Array.isArray(sources)
        ? sources.filter(
            (source): source is string => typeof source === "string"
          )
        : [];
    }
  } catch {
    // A map that does not parse names nothing; the JS scan still runs.
  }
  return [];
}

/**
 * sharp and fontkit (OG cards) and imagetools (`?picture` images) run at
 * build time only: fail when the Worker's code or sourcemaps name one, or a
 * client chunk carries sharp's or fontkit's marker.
 */
function checkBuildOnly(dir: string): void {
  const bundle = join(dir, "..", "bundle");
  const worker = filesIn(bundle, [".js", ".mjs"]);
  const client = filesIn(join(dir, "assets"), [".js", ".mjs"]);
  // Nothing scanned would pass silently: a moved build layout is a failure.
  if (worker.length === 0 || client.length === 0) {
    fail(dir, "no Worker or client bundle to scan for build-only packages");
  }
  const scripts = [...worker, ...client];
  for (const file of scripts) {
    const code = readFileSync(file, "utf8");
    for (const { name, marker } of BUILD_ONLY) {
      if (code.includes(marker)) {
        fail(relative(dir, file), `ships ${name}, a build-time-only package`);
      }
    }
  }
  for (const file of filesIn(bundle, [".map"])) {
    for (const source of mapSources(file)) {
      const name = BUILD_ONLY_SOURCE_RE.exec(source)?.groups?.name;
      if (name) {
        fail(relative(dir, file), `bundles ${name} (${source})`);
      }
    }
  }
  console.log(
    `Build-only packages (sharp, fontkit, imagetools): scanned ${scripts.length} bundle files`
  );
}

function main(): void {
  const dir = process.argv[2] ?? ".cloudflare/output/v1/workers/default/assets";
  const site = siteFor(parseBuildEnv(process.env));
  if (!existsSync(dir)) {
    console.error(`${dir}: assets directory not found (run pnpm build)`);
    process.exit(1);
  }
  const pages: Page[] = walk(dir)
    .filter((file) => file.endsWith(".html"))
    .sort()
    .map((file) => {
      const name = relative(dir, file);
      return {
        file: name,
        path: urlPathFor(name),
        html: readFileSync(file, "utf8"),
        canonical: null,
      };
    });
  if (pages.length === 0) {
    fail(dir, "no HTML pages");
  }
  for (const page of pages) {
    checkPage(page, site, dir);
  }
  // Within each language: a page and its English twin may share a title (a
  // belt's name; the site's own on the home), and hreflang pairs them.
  for (const inLanguage of [
    pages.filter((page) => !ENGLISH_RE.test(page.path)),
    pages.filter((page) => ENGLISH_RE.test(page.path)),
  ]) {
    checkDuplicates(inLanguage, "title", titleOf);
    checkDuplicates(inLanguage, "description", (html) =>
      meta(html, "description")
    );
  }
  checkRobots(dir, site);
  checkSitemap(dir, site, pages);
  checkLlms(dir, site, pages);
  checkSearchIndex(dir, pages);
  checkHeaders(dir, site);
  checkBudget(dir, site, pages);
  reportHtml(pages);
  checkBuildOnly(dir);
  for (const failure of failures) {
    console.error(failure);
  }
  const mode = site.indexable ? "production" : "preview";
  console.log(
    `check-seo (${mode}, ${site.url}): ${pages.length} pages, ${failures.length} failures`
  );
  process.exitCode = failures.length > 0 ? 1 : 0;
}

main();
