import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Part } from "@/content/bundled";
import { pageData } from "@/content/bundled";
import type { HeadOptions } from "@/content/page-data";
import { pageHead } from "@/content/page-data";
import type { Program } from "@/content/schema";
import { ENGLISH_PATHS } from "@/i18n/url-patterns";
import { agentResponse, llmsTxt, sitemapXml } from "./agent-files";
import { publicPages } from "./content";
import { SITE, SITE_NAME } from "./site";

// Every public page's head as its route builds it (src/routes/**: the
// loader's pageData, then pageHead), held to the rules scripts/check-seo.ts
// enforces on the build, so a broken title, canonical or hreflang fails
// `pnpm test`, not only a build. Spanish only: the unit tests compile
// Paraglide with English off (vitest.config.ts), where pageHead has no
// English URL to give a page.

const NOW = new Date();
/** The lists a head reads: a Course's program and cohorts, the Events'. */
const PARTS: Part[] = ["cohorts", "programs"];
const SCHEMA_ORG = "https://schema.org";
const URL_BLOCK = /<url>(?<body>[\s\S]*?)<\/url>/gu;
const LOC = /<loc>(?<loc>[^<]+)<\/loc>/u;
const XHTML_LINK =
  /<xhtml:link rel="alternate" hreflang="(?<hreflang>[^"]+)" href="(?<href>[^"]+)"\/>/gu;
const MD_LINK = /^- \[[^\]]+\]\((?<url>[^\s)]+\.md)\)/gmu;
/** check-seo.ts's URL-valued JSON-LD keys: a page of this site, or a file. */
const PAGE_KEYS = new Set(["@id", "url", "item"]);
const FILE_KEYS = new Set(["image", "logo"]);

/**
 * The tags as TanStack reads them. pageHead's type is `{}` (a route without
 * loader data gets no tags), so its head is parsed, every key kept.
 */
const HeadSchema = z.object({
  meta: z.array(
    z.looseObject({
      title: z.string().optional(),
      name: z.string().optional(),
      property: z.string().optional(),
      content: z.string().optional(),
    })
  ),
  links: z.array(
    z.looseObject({
      rel: z.string(),
      href: z.string(),
      hreflang: z.string().optional(),
      type: z.string().optional(),
    })
  ),
  scripts: z.array(
    z.looseObject({
      type: z.literal("application/ld+json"),
      children: z.string(),
    })
  ),
});
type Head = z.infer<typeof HeadSchema>;

/** A JSON-LD block as check-seo.ts reads it: an object on schema.org. */
const LdBlock = z.looseObject({
  "@context": z.literal(SCHEMA_ORG),
  "@type": z.string(),
});

/** What a page's route adds to its head: a program's page its Course, the
 * calendar its Events. */
function headOptions(id: string, programs: Program[]): HeadOptions {
  if (id === "calendario") {
    return { events: true };
  }
  return programs.some((program) => program.slug === id) ? { course: id } : {};
}

const PUBLIC = publicPages();
const PAGES = PUBLIC.filter((page) => page.locale === "es").map((page) => {
  const data = pageData(page.id, page.locale, NOW, PARTS);
  const options = headOptions(page.id, data.programs);
  return {
    path: page.path,
    title: page.title,
    description: page.description,
    course: options.course !== undefined,
    head: HeadSchema.parse(pageHead(data, options)),
  };
});

/** The name a head gives a page: the home goes by the site's (page-data.ts). */
const NAMES = new Map(
  PAGES.map((page): [string, string] => [
    page.path,
    page.path === "/" ? SITE_NAME : page.title,
  ])
);
/** Every page at the URL its canonical should name. */
const CANONICALS = new Set(PAGES.map((page) => `${SITE.url}${page.path}`));

/** A page's file name: `/index` for the home (its OG card, its twin). */
const fileName = (path: string) => (path === "/" ? "/index" : path);

/** The values that appear more than once. */
const repeated = <T>(values: T[]) =>
  values.filter((value, index) => values.indexOf(value) !== index);

const byLoc = (a: { loc: string }, b: { loc: string }) =>
  a.loc.localeCompare(b.loc);

/** Each meta tag's content by its name or property (the title has neither). */
function tags(head: Head): Record<string, string | undefined> {
  const byKey = new Map<string, string | undefined>();
  for (const tag of head.meta) {
    const key = tag.name ?? tag.property;
    if (key !== undefined) {
      byKey.set(key, tag.content);
    }
  }
  return Object.fromEntries(byKey);
}

function canonicalOf(head: Head): string {
  return head.links.find((link) => link.rel === "canonical")?.href ?? "";
}

function twinOf(head: Head): string {
  return head.links.find((link) => link.type === "text/markdown")?.href ?? "";
}

function hreflangOf(head: Head) {
  return head.links.flatMap(({ hreflang, href }) =>
    hreflang === undefined ? [] : [{ hreflang, href }]
  );
}

/** The head's JSON-LD blocks, parsed. */
function jsonLd(head: Head) {
  return head.scripts.map((script) =>
    LdBlock.parse(JSON.parse(script.children))
  );
}

/** `/entrenamiento/green-belt`'s parent pages: `/entrenamiento`. */
function parents(path: string): string[] {
  const parts = path.split("/").filter(Boolean);
  return parts
    .slice(1)
    .map((_, index) => `/${parts.slice(0, index + 1).join("/")}`);
}

interface Property {
  at: string;
  key: string;
  value: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Every property of a JSON value, nested nodes and array items included. */
function properties(node: unknown, at: string): Property[] {
  if (Array.isArray(node)) {
    const items: unknown[] = node;
    return items.flatMap((item, index) => properties(item, `${at}[${index}]`));
  }
  if (!isRecord(node)) {
    return [];
  }
  return Object.entries(node).flatMap(([key, value]) => [
    { at: `${at}.${key}`, key, value },
    ...properties(value, `${at}.${key}`),
  ]);
}

/**
 * check-seo.ts's rules for one JSON-LD property: never null, and a URL where
 * one belongs, absolute on this site: a page's canonical (its fragment
 * aside: `/#organization` is the home), or a file.
 */
function ldProblems({ at, key, value }: Property): string[] {
  if (value === null) {
    return [`${at} is null`];
  }
  const isPage = PAGE_KEYS.has(key);
  if (!(isPage || FILE_KEYS.has(key))) {
    return [];
  }
  if (typeof value !== "string" || !URL.canParse(value)) {
    return [`${at} is not an absolute URL`];
  }
  const url = new URL(value);
  url.hash = "";
  const onSite = isPage ? CANONICALS.has(url.href) : url.origin === SITE.url;
  return onSite ? [] : [`${at} ${value} is not on a page of ${SITE.url}`];
}

describe("every public page's head", () => {
  it("walks every page route once", () => {
    expect(PAGES.map((page) => page.path).sort()).toEqual(
      Object.keys(ENGLISH_PATHS).sort()
    );
  });

  it.each(PAGES)(
    "titles $path after the site and shares it with its own card",
    ({ path, title, description, head }) => {
      const name = NAMES.get(path);
      const image = `${SITE.url}/og${fileName(path)}.png`;
      expect(head.meta.filter((tag) => tag.title !== undefined)).toEqual([
        { title: path === "/" ? SITE_NAME : `${title} | ${SITE_NAME}` },
      ]);
      const meta = tags(head);
      // check-seo.ts fails a page with a blank title or description.
      expect(meta["og:title"]?.trim()).toBeTruthy();
      expect(meta.description?.trim()).toBeTruthy();
      expect(meta).toMatchObject({
        description,
        "og:type": "website",
        "og:site_name": SITE_NAME,
        "og:locale": "es_MX",
        "og:title": name,
        "og:description": description,
        "og:image": image,
        "og:image:width": "1200",
        "og:image:height": "630",
        "twitter:card": "summary_large_image",
        "twitter:title": name,
        "twitter:description": description,
        "twitter:image": image,
      });
    }
  );

  it.each(PAGES)(
    "gives $path one canonical on the site, followed by og:url, hreflang and its .md twin",
    ({ path, head }) => {
      const canonical = canonicalOf(head);
      // Absolute on the build's origin, no trailing slash but the home's: the
      // origin and a slash, as the sitemap lists it.
      expect(canonical).toBe(`${SITE.url}${path}`);
      expect(new URL(canonical).origin).toBe(SITE.url);
      expect(canonical.endsWith("/")).toBe(path === "/");
      expect(tags(head)["og:url"]).toBe(canonical);
      // English is off in the unit tests: the page itself, and x-default.
      expect(head.links).toEqual([
        { rel: "canonical", href: canonical },
        { rel: "alternate", hreflang: "es-MX", href: canonical },
        { rel: "alternate", hreflang: "x-default", href: canonical },
        {
          rel: "alternate",
          type: "text/markdown",
          href: `${SITE.url}${fileName(path)}.md`,
        },
      ]);
    }
  );

  it.each(PAGES)(
    "describes $path in JSON-LD on schema.org that links only pages of this site",
    ({ path, course, head }) => {
      const blocks = jsonLd(head);
      expect(
        blocks.flatMap((block) =>
          properties(block, block["@type"]).flatMap(ldProblems)
        )
      ).toEqual([]);
      // A program's page presents its program as a Course at its own URL.
      const url = `${SITE.url}${path}`;
      expect(
        blocks
          .filter((block) => block["@type"] === "Course")
          .map((block) => [block["@id"], block.url])
      ).toEqual(course ? [[`${url}#course`, url]] : []);
    }
  );

  it.each(PAGES)(
    "leads $path's breadcrumbs from the home through its parent pages",
    ({ path, head }) => {
      const items = ["/", ...parents(path), path].map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: NAMES.get(crumb),
        item: `${SITE.url}${crumb}`,
      }));
      // Every page but the home, ending at its canonical (check-seo.ts).
      expect(
        jsonLd(head).filter((block) => block["@type"] === "BreadcrumbList")
      ).toEqual(
        path === "/"
          ? []
          : [
              {
                "@context": SCHEMA_ORG,
                "@type": "BreadcrumbList",
                itemListElement: items,
              },
            ]
      );
    }
  );

  it("gives every page a title and a description no other page has", () => {
    const titles = PAGES.map(
      ({ head }) => head.meta.find((tag) => tag.title !== undefined)?.title
    );
    expect(repeated(titles)).toEqual([]);
    expect(repeated(PAGES.map(({ head }) => tags(head).description))).toEqual(
      []
    );
  });
});

describe("every public page in the agent files", () => {
  it("lists each page once in sitemap.xml, at its canonical with its hreflang set", () => {
    const listed = [...sitemapXml(PUBLIC, SITE).matchAll(URL_BLOCK)].map(
      (match) => {
        const body = match.groups?.body ?? "";
        return {
          loc: LOC.exec(body)?.groups?.loc ?? "",
          alternates: [...body.matchAll(XHTML_LINK)].map((link) => ({
            hreflang: link.groups?.hreflang,
            href: link.groups?.href,
          })),
        };
      }
    );
    const heads = PAGES.map(({ head }) => ({
      loc: canonicalOf(head),
      alternates: hreflangOf(head),
    }));
    expect(listed.sort(byLoc)).toEqual(heads.sort(byLoc));
  });

  it("lists each page's .md twin once in llms.txt", () => {
    const twins = [...llmsTxt(PUBLIC, SITE).matchAll(MD_LINK)].map(
      (match) => match.groups?.url
    );
    expect(twins.sort()).toEqual(PAGES.map(({ head }) => twinOf(head)).sort());
  });

  it("serves the .md twin each head links, naming the page as its canonical", () => {
    for (const { path, head } of PAGES) {
      const response = agentResponse(new Request(twinOf(head)), SITE, PUBLIC);
      expect(response?.status, path).toBe(200);
      expect(response?.headers.get("link"), path).toBe(
        `<${canonicalOf(head)}>; rel="canonical"`
      );
    }
  });
});
