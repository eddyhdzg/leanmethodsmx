/**
 * Checks the prerendered build output for the SEO and agent-readiness
 * contract (brief 06): per-page head tags, OG cards, robots.txt, sitemap.xml,
 * llms.txt and _headers, gzipped JS per page (fails over JS_GATE, logs the
 * 120 KiB target), and that the build-only fontkit, sharp and imagetools ship
 * nowhere.
 *
 * Usage: node scripts/check-seo.ts [assetsDir]
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";
import type { Site } from "../src/lib/build-env.ts";
import { parseBuildEnv, siteFor } from "../src/lib/build-env.ts";

/**
 * Gzipped JS per content page. The gate fails the build; the target is brief
 * 06's goal, logged beside each page's size. Brief 02's 15 pages measured 150
 * to 163 KiB; one initial chunk (vite.config.ts), the lazy page fetch and
 * buttonVariants apart from Base UI's Button brought them to 136 to 149 KiB,
 * the program pages with the lead form the largest (Nov 29 2026). The gate
 * sits just over that, at 150 KiB.
 */
const JS_GATE = 153_600;
const JS_TARGET = 122_880;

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
const H1_RE = /^# \S/mu;
const HEADER_NOINDEX_RE = /X-Robots-Tag:\s*noindex/iu;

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

function checkJsonLd(page: Page): void {
  const blocks = [...page.html.matchAll(JSON_LD_RE)];
  let organization = false;
  for (const block of blocks) {
    try {
      organization ||= hasType(
        JSON.parse(block.groups?.json ?? ""),
        "Organization"
      );
    } catch {
      fail(page.file, "an application/ld+json block is not valid JSON");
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
  checkJsonLd(page);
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

function checkLlms(dir: string, site: Site, pages: Page[]): void {
  const llms = readText(dir, "llms.txt");
  if (llms === null) {
    fail("llms.txt", "missing");
  } else {
    if (!H1_RE.test(llms)) {
      fail("llms.txt", "no H1");
    }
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

function checkHeaders(dir: string, site: Site): void {
  const noindex = HEADER_NOINDEX_RE.test(readText(dir, "_headers") ?? "");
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
  checkDuplicates(pages, "title", titleOf);
  checkDuplicates(pages, "description", (html) => meta(html, "description"));
  checkRobots(dir, site);
  checkSitemap(dir, site, pages);
  checkLlms(dir, site, pages);
  checkHeaders(dir, site);
  checkBudget(dir, site, pages);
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
