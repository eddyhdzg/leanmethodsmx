import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { readContent } from "../src/content/read-content";
import { englishPath } from "../src/i18n/url-patterns";
import { parseBuildEnv, siteFor } from "../src/lib/build-env";

// The site the build under test was made for: a PR preview when the quality
// job passes PR_NUMBER, production otherwise.
const env = parseBuildEnv(process.env);
const site = siteFor(env);

const TEXT_PLAIN = /^text\/plain/u;
const XML = /xml/u;
const PRIVATE_OR_MD = /^\/(?:admin|api)(?:\/|$)|\.md$/u;
const H1 = /^# \S/mu;
const MARKDOWN = /^text\/markdown/u;
const FENCE = /^---$/mu;
const AGENT = /^agent:/mu;
const ENDPOINT = /^\s*endpoint:.*\/\.well-known\/search/mu;
const INDEX_MD = /\/index\.md$/u;
const PNG = /^image\/png/u;
const LOC = /<loc>(?<loc>[^<]+)<\/loc>/gu;
const HTML = /^text\/html/u;
const URL_BLOCK = /<url>(?<body>[\s\S]*?)<\/url>/gu;
const ONE_LOC = /<loc>(?<loc>[^<]+)<\/loc>/u;
const XHTML_LINK = /<xhtml:link\b[^>]*>/gu;
const LINK_TAG = /<link\b[^>]*>/gu;
const ATTR = /(?<name>[\w:-]+)="(?<value>[^"]*)"/gu;
const MD_LINK = /\[[^\]]+\]\((?<url>[^\s)]+)\)/gu;
const SITE_LINK = /\]\((?<href>\/[^\s)]*)\)/gu;

/**
 * An English page's Markdown as agents get it: its site links at their
 * English URLs (src/lib/seo/content.ts), the anchors unchanged.
 */
function withEnglishLinks(body: string): string {
  return body.replace(SITE_LINK, (_link, href: string) => {
    const [path = "", hash] = href.split("#");
    const english = englishPath(path) ?? path;
    return `](${english}${hash === undefined ? "" : `#${hash}`})`;
  });
}

// sitemapXml (src/lib/seo/agent-files.ts) lists a page in each enabled
// locale it exists in, then x-default, the Spanish page.
const HREFLANGS = env.FEATURE_EN
  ? ["en", "es-MX", "x-default"]
  : ["es-MX", "x-default"];

// The prerendered agent files. The asset router answers them, so their types
// come from the build's _headers, which vite preview's miniflare applies as
// a deployed Worker does.
const AGENT_FILES = [
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/llms-full.txt",
];

// A local build's absolute links point at production, so follow them by
// pathname on whatever baseURL serves this run.
function pathOf(url: string): string {
  return new URL(url, site.url).pathname;
}

async function text(request: APIRequestContext, path: string) {
  const response = await request.get(path);
  return { response, body: await response.text() };
}

/** A tag's double-quoted attributes, as TanStack and sitemapXml write them. */
function attrs(tag: string): Partial<Record<string, string>> {
  return Object.fromEntries(
    [...tag.matchAll(ATTR)].map((match) => [
      match.groups?.name ?? "",
      match.groups?.value ?? "",
    ])
  );
}

/** Each sitemap `<url>`: its loc and its hreflang alternates. */
async function sitemapUrls(request: APIRequestContext) {
  const { body } = await text(request, "/sitemap.xml");
  return [...body.matchAll(URL_BLOCK)].map((match) => {
    const block = match.groups?.body ?? "";
    return {
      loc: ONE_LOC.exec(block)?.groups?.loc ?? "",
      alternates: [...block.matchAll(XHTML_LINK)].map((tag) => attrs(tag[0])),
    };
  });
}

/** Front matter as agent-files.test.ts reads it: each value JSON, a string. */
function frontMatter(markdown: string): Record<string, unknown> {
  const [, front = ""] = markdown.split("---\n");
  return Object.fromEntries(
    front
      .trimEnd()
      .split("\n")
      .filter((line) => !line.endsWith(":"))
      .map((line) => {
        const [key = "", ...rest] = line.trim().split(": ");
        const value: unknown = JSON.parse(rest.join(": "));
        return [key, value];
      })
  );
}

test("robots.txt names the sitemap and matches the environment", async ({
  request,
}) => {
  const { response, body } = await text(request, "/robots.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(TEXT_PLAIN);
  expect(body).toContain(`Sitemap: ${site.url}/sitemap.xml`);
  const rule = site.indexable ? "Allow: /" : "Disallow: /";
  expect(body.split("\n").map((line) => line.trim())).toContain(rule);
});

test("sitemap.xml lists public pages only", async ({ request }) => {
  const { response, body } = await text(request, "/sitemap.xml");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(XML);
  expect(body).toContain(`<loc>${site.url}/</loc>`);
  const locs = [...body.matchAll(LOC)].map((m) => pathOf(m.groups?.loc ?? ""));
  for (const path of locs) {
    expect(path).not.toMatch(PRIVATE_OR_MD);
  }
});

test("sitemap.xml lists every Spanish page, and with English on every English slug", async ({
  request,
}) => {
  const spanish = readContent().sources.pages.map((page) => page.path);
  const english = env.FEATURE_EN
    ? spanish.flatMap((path) => englishPath(path) ?? [])
    : [];
  const locs = (await sitemapUrls(request)).map(({ loc }) => pathOf(loc));
  expect(locs.sort()).toEqual([...spanish, ...english].sort());
});

test("every sitemap URL answers 200 HTML with the build's hreflang alternates", async ({
  request,
}) => {
  const urls = await sitemapUrls(request);
  expect(urls.length).toBeGreaterThan(0);
  // A redirect is a failure: the sitemap must list the final URL.
  const pages = await Promise.all(
    urls.map(async (url) => ({
      ...url,
      response: await request.get(pathOf(url.loc), { maxRedirects: 0 }),
    }))
  );
  for (const { loc, alternates, response } of pages) {
    expect(response.status(), loc).toBe(200);
    expect(response.headers()["content-type"], loc).toMatch(HTML);
    // Each once, only enabled ones, Spanish and x-default always: with
    // English off, exactly es-MX and x-default.
    const hreflangs = alternates.map((link) => link.hreflang);
    expect([...new Set(hreflangs)].sort(), loc).toEqual([...hreflangs].sort());
    expect(HREFLANGS, loc).toEqual(expect.arrayContaining(hreflangs));
    expect(hreflangs, loc).toEqual(
      expect.arrayContaining(["es-MX", "x-default"])
    );
    // The page's own language is the loc, x-default the Spanish page: with
    // English off, every alternate is the loc.
    const own = alternates.filter(
      (link) => link.hreflang !== "x-default" && link.href === loc
    );
    expect(own, loc).toHaveLength(1);
    const href = (hreflang: string) =>
      alternates.find((link) => link.hreflang === hreflang)?.href;
    expect(href("x-default"), loc).toBe(href("es-MX"));
  }
});

test("every sitemap page links a Markdown twin whose canonical is the page", async ({
  request,
}) => {
  const twins = await Promise.all(
    (await sitemapUrls(request)).map(async ({ loc }) => {
      const { body: html } = await text(request, pathOf(loc));
      const href = [...html.matchAll(LINK_TAG)]
        .map((tag) => attrs(tag[0]))
        .find(
          (link) => link.rel === "alternate" && link.type === "text/markdown"
        )?.href;
      return { loc, href, ...(await text(request, pathOf(href ?? ""))) };
    })
  );
  expect(twins.length).toBeGreaterThan(0);
  for (const { loc, href, response, body } of twins) {
    expect(href, loc).toBeTruthy();
    expect(response.status(), href).toBe(200);
    expect(response.headers()["content-type"], href).toBe(
      "text/markdown; charset=utf-8"
    );
    expect(body.startsWith("---\n"), href).toBe(true);
    const front = frontMatter(body);
    for (const [key, value] of Object.entries(front)) {
      expect(typeof value, `${href} ${key}`).toBe("string");
    }
    expect(front.canonical, href).toBe(loc);
  }
});

test("every llms.txt link answers 200, in Markdown for the twins and the search", async ({
  request,
}) => {
  const { body } = await text(request, "/llms.txt");
  const links = [...body.matchAll(MD_LINK)].map(
    (match) => new URL(match.groups?.url ?? "", site.url)
  );
  expect(links.length).toBeGreaterThan(0);
  const responses = await Promise.all(
    links.map((url) =>
      request.get(url.pathname + url.search, { maxRedirects: 0 })
    )
  );
  for (const [index, response] of responses.entries()) {
    expect(response.status(), links[index]?.href).toBe(200);
  }
  // The `.md` twins and /.well-known/search?q=... answer in Markdown.
  const markdown = responses.filter((_, index) => {
    const path = links[index]?.pathname ?? "";
    return path.endsWith(".md") || path === "/.well-known/search";
  });
  expect(markdown.length).toBeGreaterThan(1);
  for (const response of markdown) {
    expect(response.headers()["content-type"], response.url()).toMatch(
      MARKDOWN
    );
  }
});

test("the agent files declare UTF-8", async ({ request }) => {
  const responses = await Promise.all(
    AGENT_FILES.map((path) => request.get(path))
  );
  for (const [index, response] of responses.entries()) {
    const path = AGENT_FILES[index];
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).toContain("charset=utf-8");
  }
});

test("llms.txt points agents at the markdown and the search", async ({
  request,
}) => {
  const { response, body } = await text(request, "/llms.txt");
  expect(response.status()).toBe(200);
  expect(body).toMatch(H1);
  expect(body).toContain("/index.md");
  expect(body).toContain("/.well-known/search");
});

test("llms-full.txt holds the page content", async ({ request }) => {
  const { response, body } = await text(request, "/llms-full.txt");
  expect(response.status()).toBe(200);
  // Every Spanish page's Markdown, as content/ holds it, and every English
  // one's with English on.
  const shown = readContent().pages.filter(
    (page) => page.locale === "es" || env.FEATURE_EN
  );
  for (const page of shown) {
    const markdown = page.body.trim();
    expect(body, `${page.locale} ${page.id}`).toContain(
      page.locale === "en" ? withEnglishLinks(markdown) : markdown
    );
  }
});

// The home's twin, with English on: its cards link the English pages.
for (const path of env.FEATURE_EN ? ["/en.md"] : []) {
  test(`${path} links the English pages, not the Spanish ones`, async ({
    request,
  }) => {
    const { response, body } = await text(request, path);
    expect(response.status()).toBe(200);
    expect(body).toContain("](/en/training)");
    expect(body).toContain("](/en/consulting)");
    expect(body).not.toContain("](/entrenamiento)");
  });
}

test("/index.md is markdown with agent front matter", async ({ request }) => {
  const { response, body } = await text(request, "/index.md");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toMatch(MARKDOWN);
  expect(body.startsWith("---")).toBe(true);
  const front = body.split(FENCE)[1] ?? "";
  expect(front).toMatch(AGENT);
  expect(front).toMatch(ENDPOINT);
});

test("an unknown .md is a markdown 404", async ({ request }) => {
  const response = await request.get("/no-existe.md");
  expect(response.status()).toBe(404);
  expect(response.headers()["content-type"]).toMatch(MARKDOWN);
});

test("home head links its twins, image and structured data", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const markdown = page.locator('link[rel="alternate"][type="text/markdown"]');
  await expect(markdown).toHaveAttribute("href", INDEX_MD);
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);

  const ogImage = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  expect(ogImage).toBeTruthy();
  const image = await request.get(pathOf(ogImage ?? ""));
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toMatch(PNG);

  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .allTextContents();
  expect(blocks.some((block) => block.includes('"Organization"'))).toBe(true);
});

test("noindex appears exactly when the site is not indexable", async ({
  page,
  request,
}) => {
  // The Worker's answers, and a static asset (_headers on a preview).
  const paths = ["/", "/index.md", "/llms.txt"];
  const responses = await Promise.all(paths.map((path) => request.get(path)));
  for (const [index, response] of responses.entries()) {
    const header = response.headers()["x-robots-tag"] ?? "";
    expect(header, paths[index]).toBe(
      site.indexable ? "" : "noindex, nofollow"
    );
  }
  await page.goto("/");
  const robots = await page
    .locator('meta[name="robots"]')
    .evaluateAll((metas) =>
      metas.map((meta) => meta.getAttribute("content") ?? "")
    );
  expect(robots.some((content) => content.includes("noindex"))).toBe(
    !site.indexable
  );
});

test("the 404 page offers the site search", async ({ page }) => {
  await page.goto("/no-existe-esta-pagina");
  const trigger = page
    .getByRole("main")
    .locator("button[data-command-trigger]");
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAccessibleName("Buscar");
});
