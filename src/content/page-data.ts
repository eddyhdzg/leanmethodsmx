import type { HeroPhoto } from "@/lib/hero-photo";
import { heroPreloadLinks } from "@/lib/hero-photo";
import { pageHead as seoHead } from "@/lib/seo/head";
import type { JsonLdObject } from "@/lib/seo/jsonld";
import { courseJsonLd, eventsJsonLd } from "@/lib/seo/jsonld";
import { localizedPath, SITE, SITE_NAME } from "@/lib/seo/site";
import { getLocale } from "@/paraglide/runtime.js";
import type { Part } from "./bundled";
import type { getPageData } from "./fetch-page";

export type LoadedPage = Awaited<ReturnType<typeof getPageData>>;

/**
 * A route's loader: the page `id` (its content/<locale>/<id>.md) in this locale,
 * and the site-wide lists its page draws (`parts`): the others come empty,
 * as every prerendered page carries its data a second time, for hydration.
 * A prerendered page hydrates from the data in its own HTML and never runs
 * this, so the server function's client (fetch-page.ts, with seroval) is
 * imported here, on the first client navigation, never with the page.
 */
export async function loadPage(
  id: string,
  parts: Part[] = []
): Promise<LoadedPage> {
  const { getPageData: fetchPage } = await import("./fetch-page");
  return await fetchPage({ data: { id, locale: getLocale(), parts } });
}

/** What a page adds to its head: its program's Course, the calendar's
 * Events, or its hero photo's preload. */
export interface HeadOptions {
  /** The program slug a program page presents. */
  course?: string;
  events?: boolean;
  /** The page's hero photo, preloaded (src/lib/hero-photo.ts). */
  hero?: HeroPhoto;
}

const programPath = (slug: string) => `/entrenamiento/${slug}`;

function structuredData(
  data: LoadedPage,
  options: HeadOptions,
  locale: ReturnType<typeof getLocale>
): JsonLdObject[] {
  const { programs, cohorts } = data;
  const now = new Date();
  const program = programs.find((p) => p.slug === options.course);
  const course = program
    ? courseJsonLd(SITE, {
        program,
        path: localizedPath(programPath(program.slug), locale),
        locale,
        cohorts,
        now,
      })
    : null;
  const events = options.events
    ? eventsJsonLd(SITE, {
        cohorts,
        programs,
        programPath: (slug) => localizedPath(programPath(slug), locale),
        now,
      })
    : [];
  return [...(course ? [course] : []), ...events];
}

/**
 * The page's `<head>` (src/lib/seo/head.ts): title and description from its
 * front matter, canonical, hreflang, OG card, breadcrumbs and JSON-LD. The
 * home's title is the site's name.
 */
export function pageHead(
  data: LoadedPage | undefined,
  options: HeadOptions = {}
) {
  if (!data) {
    return {};
  }
  const locale = getLocale();
  const { page } = data;
  const head = seoHead({
    path: page.path,
    locale,
    title: page.path === "/" ? SITE_NAME : page.title,
    description: page.description,
    trail: data.trail.map((crumb) => ({
      name: crumb.name,
      path: localizedPath(crumb.path, locale),
    })),
    jsonLd: structuredData(data, options, locale),
  });
  return options.hero
    ? { ...head, links: [...head.links, ...heroPreloadLinks(options.hero)] }
    : head;
}
