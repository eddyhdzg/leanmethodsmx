import type { Site } from "@/lib/build-env";
import { HTML_LANG } from "@/lib/i18n";
import type { Locale } from "@/paraglide/runtime.js";
import { baseLocale } from "@/paraglide/runtime.js";
import type { JsonLdObject } from "./jsonld";
import { breadcrumbJsonLd, organizationJsonLd } from "./jsonld";
import {
  absoluteUrl,
  CONTACT,
  enabledLocales,
  localizedPath,
  markdownPath,
  ogImagePath,
  SITE,
  SITE_NAME,
} from "./site";

/**
 * `<head>` tags for public pages. Client safe (heads re-run on navigation):
 * routes pass plain data, never the Zod content layer.
 *
 * Links are never deduplicated across routes (meta are, deepest wins), so the
 * canonical, hreflang and Markdown links come only from the leaf route.
 */

/**
 * A JSON-LD `<script>`. `<` is escaped so no value can close the tag; `&`
 * and `>` too, like TanStack's own serializer.
 */
export function jsonLdScript(data: JsonLdObject) {
  const json = JSON.stringify(data).replace(
    /[<>&]/gu,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
  return { type: "application/ld+json", children: json };
}

export interface PageHeadInput {
  /** Description, at most 160 characters (PageSchema). */
  description: string;
  /** Extra JSON-LD: a program's Course, the calendar's Events. */
  jsonLd?: JsonLdObject[];
  locale: Locale;
  /** The page's base (Spanish) path: `/`, `/entrenamiento/green-belt`. */
  path: string;
  /** Bare page title; the site name is added here. */
  title: string;
  /** Ancestors between home and this page, as localized URL paths. */
  trail?: Array<{ name: string; path: string }>;
}

const OG_LOCALE: Record<Locale, string> = { es: "es_MX", en: "en_US" };

/** "Page | Lean Methods México", or the site name alone for the home. */
export function documentTitle(title: string): string {
  return title === SITE_NAME ? title : `${title} | ${SITE_NAME}`;
}

function alternateLinks(path: string, site: Site) {
  const links = enabledLocales().map((locale) => ({
    rel: "alternate",
    hreflang: HTML_LANG[locale],
    href: absoluteUrl(localizedPath(path, locale), site),
  }));
  links.push({
    rel: "alternate",
    hreflang: "x-default",
    href: absoluteUrl(localizedPath(path, baseLocale), site),
  });
  return links;
}

function breadcrumbs(input: PageHeadInput, urlPath: string, site: Site) {
  if (input.path === "/") {
    return [];
  }
  const home = { name: SITE_NAME, path: localizedPath("/", input.locale) };
  const self = { name: input.title, path: urlPath };
  return [breadcrumbJsonLd(site, [home, ...(input.trail ?? []), self])];
}

export function pageHead(input: PageHeadInput, site: Site = SITE) {
  const urlPath = localizedPath(input.path, input.locale);
  const url = absoluteUrl(urlPath, site);
  const image = absoluteUrl(ogImagePath(urlPath), site);
  const title = documentTitle(input.title);
  const jsonLd = [
    ...breadcrumbs(input, urlPath, site),
    ...(input.jsonLd ?? []),
  ];
  return {
    meta: [
      { title },
      { name: "description", content: input.description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:locale", content: OG_LOCALE[input.locale] },
      { property: "og:title", content: input.title },
      { property: "og:description", content: input.description },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: input.title },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: input.title },
      { name: "twitter:description", content: input.description },
      { name: "twitter:image", content: image },
    ],
    scripts: jsonLd.map(jsonLdScript),
    links: [
      { rel: "canonical", href: url },
      ...alternateLinks(input.path, site),
      {
        rel: "alternate",
        type: "text/markdown",
        href: absoluteUrl(markdownPath(urlPath), site),
      },
    ],
  };
}

/** Site-wide tags for the root route: the organization, noindex on previews. */
export function siteHead(site: Site = SITE, contact = CONTACT) {
  return {
    meta: site.indexable ? [] : [{ name: "robots", content: "noindex" }],
    scripts: [jsonLdScript(organizationJsonLd(site, contact))],
  };
}
