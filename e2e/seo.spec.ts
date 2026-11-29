import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { readContent } from "../src/content/read-content";
import { parseBuildEnv, siteFor } from "../src/lib/build-env";

// The site the build under test was made for: a PR preview when the quality
// job passes PR_NUMBER, production otherwise.
const site = siteFor(parseBuildEnv(process.env));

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

// A local build's absolute links point at production, so follow them by
// pathname on whatever baseURL serves this run.
function pathOf(url: string): string {
  return new URL(url, site.url).pathname;
}

async function text(request: APIRequestContext, path: string) {
  const response = await request.get(path);
  return { response, body: await response.text() };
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
  // Every Spanish page's Markdown, as content/ holds it.
  const spanish = readContent().pages.filter((page) => page.locale === "es");
  for (const page of spanish) {
    expect(body, page.id).toContain(page.body.trim());
  }
});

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
  const paths = ["/", "/index.md"];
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
