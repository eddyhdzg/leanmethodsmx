import { describe, expect, it } from "vitest";
import { homePage } from "@/content/fixtures";
import type { Page } from "@/content/schema";
import { PRODUCTION_URL, parseBuildEnv, siteFor } from "@/lib/build-env";
import {
  agentResponse,
  llmsFullTxt,
  llmsTxt,
  pageMarkdown,
  robotsTxt,
  sitemapXml,
  withIndexing,
} from "./agent-files";
import { assetHeaders } from "./asset-headers";

const production = siteFor(parseBuildEnv({}));
const preview = siteFor(parseBuildEnv({ PR_NUMBER: "7" }));
const DISALLOW_ALL = /^Disallow: \/$/mu;
const PREVIEW_RULES = /^User-agent: \*\nDisallow: \/$/mu;
const LOC = /<loc>(?<loc>[^<]+)<\/loc>/gu;
const PRIVATE_LOC = /\/admin|\/api|\.md</u;
const XML_HEAD = /^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset /u;
const LLMS_HEAD = /^# Lean Methods México\n\n> Consultoría/u;
const NOT_FOUND = /^# Página no encontrada/u;
const PREVIEW_URL = "https://leanmethodsmx-pr-7.eddyhdzg.workers.dev";

const contact: Page = {
  id: "contacto",
  locale: "es",
  path: "/contacto",
  title: "Contacto & dudas",
  description: "Escríbenos.",
  body: "## Escríbenos\n\nTe respondemos pronto.",
  updated: "2026-11-20",
};
const PAGES = [homePage, contact];

const get = (path: string, method = "GET") =>
  agentResponse(
    new Request(`${PRODUCTION_URL}${path}`, { method }),
    production,
    PAGES
  );

describe("robots.txt", () => {
  it("lets production be crawled and points at the absolute sitemap", () => {
    const robots = robotsTxt(production);
    expect(robots).toContain("User-agent: *\nAllow: /\n");
    expect(robots).toContain("Disallow: /admin\nDisallow: /api\n");
    expect(robots).not.toMatch(DISALLOW_ALL);
    expect(robots).toContain(`Sitemap: ${PRODUCTION_URL}/sitemap.xml\n`);
  });

  it("keeps every crawler off a preview, sitemap still absolute", () => {
    const robots = robotsTxt(preview);
    expect(robots).toMatch(PREVIEW_RULES);
    expect(robots).not.toContain("Allow: /");
    expect(robots).toContain(`Sitemap: ${PREVIEW_URL}/sitemap.xml\n`);
  });
});

describe("sitemap.xml", () => {
  const xml = sitemapXml(PAGES, production);

  it("lists exactly the public pages with lastmod and hreflang", () => {
    const locs = [...xml.matchAll(LOC)].map((match) => match.groups?.loc);
    expect(locs).toEqual([`${PRODUCTION_URL}/`, `${PRODUCTION_URL}/contacto`]);
    expect(xml).toContain("<lastmod>2026-11-20</lastmod>");
    expect(xml).toContain(
      `<xhtml:link rel="alternate" hreflang="es-MX" href="${PRODUCTION_URL}/contacto"/>`
    );
    expect(xml).toContain(
      `<xhtml:link rel="alternate" hreflang="x-default" href="${PRODUCTION_URL}/"/>`
    );
    expect(xml).not.toContain('hreflang="en"');
    expect(xml).not.toMatch(PRIVATE_LOC);
  });

  it("declares both namespaces", () => {
    expect(xml).toMatch(XML_HEAD);
    expect(xml).toContain(
      'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
    );
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
  });
});

describe("llms.txt", () => {
  const txt = llmsTxt(PAGES, preview);

  it("has the H1, the summary, the search endpoint and every .md twin", () => {
    expect(txt).toMatch(LLMS_HEAD);
    expect(txt).toContain(`${PREVIEW_URL}/.well-known/search`);
    expect(txt).toContain(`- [Lean Methods México](${PREVIEW_URL}/index.md): `);
    expect(txt).toContain(
      `- [Contacto & dudas](${PREVIEW_URL}/contacto.md): Escríbenos.`
    );
  });

  it("sums the site up from the Spanish home and names English once it is on", () => {
    const english: Page[] = [
      {
        ...homePage,
        locale: "en",
        title: "Every problem has a solution",
        description: "Consulting and training.",
      },
      ...PAGES,
    ];
    expect(txt).toContain("Sitio en español de México (es-MX). Cada página");
    const both = llmsTxt(english, preview);
    expect(both).toMatch(LLMS_HEAD);
    expect(both).toContain("también en inglés (en), bajo /en.");
    expect(both).toContain("- [Every problem has a solution](");
  });

  it("puts every page's Markdown in llms-full.txt", () => {
    const full = llmsFullTxt(PAGES, preview);
    expect(full).toContain("## Consultoría");
    expect(full).toContain("## Escríbenos");
    expect(full).toContain(`Markdown: ${PREVIEW_URL}/contacto.md`);
  });
});

describe("Markdown twins", () => {
  it("open with YAML front matter whose every value parses as a string", () => {
    const md = pageMarkdown(contact, production);
    const [, front = ""] = md.split("---\n");
    const values = Object.fromEntries(
      front
        .trimEnd()
        .split("\n")
        .filter((line) => !line.endsWith(":"))
        .map((line) => {
          const [key = "", ...rest] = line.trim().split(": ");
          return [key, JSON.parse(rest.join(": "))];
        })
    );
    expect(values).toMatchObject({
      title: "Contacto & dudas",
      lang: "es-MX",
      canonical: `${PRODUCTION_URL}/contacto`,
      updated: "2026-11-20",
      endpoint: `${PRODUCTION_URL}/.well-known/search`,
      method: "GET",
      documentation: `${PRODUCTION_URL}/llms.txt`,
    });
    expect(front).toContain("\nagent:\n  instructions: ");
    expect(md).toContain("\n# Contacto & dudas\n\n## Escríbenos");
  });
});

describe("agentResponse", () => {
  it("serves each site file with its type", async () => {
    const robots = get("/robots.txt");
    expect(robots?.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8"
    );
    expect(await robots?.text()).toContain("Sitemap:");
    expect(get("/sitemap.xml")?.headers.get("content-type")).toBe(
      "application/xml; charset=utf-8"
    );
    expect(get("/llms-full.txt")?.status).toBe(200);
  });

  it("serves the home twin at /index.md with a canonical Link", () => {
    const md = get("/index.md");
    expect(md?.status).toBe(200);
    expect(md?.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8"
    );
    expect(md?.headers.get("link")).toBe(
      `<${PRODUCTION_URL}/>; rel="canonical"`
    );
  });

  it("answers a missing twin, or a hidden locale's, with a Markdown 404", async () => {
    for (const path of [
      "/no-existe.md",
      "/contacto/index.md",
      "/en.md",
      "/en/index.md",
    ]) {
      const res = get(path);
      expect(res?.status, path).toBe(404);
      expect(res?.headers.get("content-type")).toBe(
        "text/markdown; charset=utf-8"
      );
    }
    expect(await get("/no-existe.md")?.text()).toMatch(NOT_FOUND);
  });

  it("redirects the prerenderer's trailing slash to the file", () => {
    const res = get("/llms.txt/");
    expect(res?.status).toBe(308);
    expect(res?.headers.get("location")).toBe(`${PRODUCTION_URL}/llms.txt`);
  });

  it("leaves pages, the API and other methods to the router", () => {
    expect(get("/")).toBeNull();
    expect(get("/contacto")).toBeNull();
    expect(get("/api/health")).toBeNull();
    expect(get("/llms.txt", "POST")).toBeNull();
  });
});

describe("assetHeaders", () => {
  it("gives each prerendered site file its UTF-8 type, nothing else in production", () => {
    expect(assetHeaders(production.indexable)).toBe(
      [
        "/robots.txt",
        "  Content-Type: text/plain; charset=utf-8",
        "",
        "/sitemap.xml",
        "  Content-Type: application/xml; charset=utf-8",
        "",
        "/llms.txt",
        "  Content-Type: text/plain; charset=utf-8",
        "",
        "/llms-full.txt",
        "  Content-Type: text/plain; charset=utf-8",
        "",
      ].join("\n")
    );
  });

  it("sets the type the Worker answers each file with", () => {
    const headers = assetHeaders(production.indexable);
    for (const path of [
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/llms-full.txt",
    ]) {
      const type = get(path)?.headers.get("content-type");
      expect(headers, path).toContain(`${path}\n  Content-Type: ${type}\n`);
    }
  });

  it("adds the preview's noindex for every static asset", () => {
    const headers = assetHeaders(preview.indexable);
    expect(headers.startsWith(assetHeaders(production.indexable))).toBe(true);
    expect(headers.endsWith("\n/*\n  X-Robots-Tag: noindex, nofollow\n")).toBe(
      true
    );
  });
});

describe("withIndexing", () => {
  it("marks every preview response noindex and leaves production alone", () => {
    const page = () =>
      new Response("ok", { headers: { "content-type": "text/html" } });
    expect(withIndexing(page(), true).headers.get("x-robots-tag")).toBe(
      "noindex, nofollow"
    );
    expect(withIndexing(page(), false).headers.get("x-robots-tag")).toBeNull();
    // Redirects carry immutable headers; the copy still gets the header.
    const redirect = withIndexing(
      Response.redirect(`${PREVIEW_URL}/`, 307),
      true
    );
    expect(redirect.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});
