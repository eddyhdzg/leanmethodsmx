import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pageHead as seoHead } from "@/lib/seo/head";
import type { JsonLdObject } from "@/lib/seo/jsonld";
import { courseJsonLd, eventsJsonLd } from "@/lib/seo/jsonld";
import { localizedPath, SITE, SITE_NAME } from "@/lib/seo/site";
import { getLocale } from "@/paraglide/runtime.js";
import { LocaleSchema, SlugSchema } from "./schema";

/**
 * A page's content, read on the server: while the build prerenders a page
 * the loader calls it in process, and after a client navigation the browser
 * fetches it from the Worker. The content module loads inside the handler,
 * so it never reaches a client bundle.
 */
const getPageData = createServerFn({ method: "GET" })
  // Inline, so the client build drops it with the rest of the validator.
  .validator(z.object({ id: SlugSchema, locale: LocaleSchema }))
  .handler(async ({ data }) => {
    const { pageData } = await import("./bundled");
    return pageData(data.id, data.locale, new Date());
  });

/** A route's loader: the page `id` (its content/es/<id>.md) in this locale. */
export function loadPage(id: string) {
  return getPageData({ data: { id, locale: getLocale() } });
}

export type LoadedPage = Awaited<ReturnType<typeof loadPage>>;

/** What a page adds to its head: its program's Course, or the calendar's
 * Events. */
export interface HeadOptions {
  /** The program slug a program page presents. */
  course?: string;
  events?: boolean;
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
  return seoHead({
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
}
