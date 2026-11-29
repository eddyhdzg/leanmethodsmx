import "@tanstack/react-start/server-only";
import { notFound } from "@tanstack/react-router";
import { upcomingCohorts } from "./cohort";
import type { Content, PageContent } from "./load";
import { loadContent } from "./load";
import type { Cohort, Locale, Program, Testimonial } from "./schema";

/**
 * `content/**`, inlined into the Worker at build and validated once. Server
 * only (the import-protection marker above): pages get it through the
 * `getPageData` server function, so no Markdown or JSON ships to the browser.
 */
const files = import.meta.glob<string>("/content/**/*.{md,json}", {
  eager: true,
  query: "?raw",
  import: "default",
});

// `/content/es/inicio.md` → `content/es/inicio.md`, as read-content.ts names them.
const content: Content = loadContent(
  Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path.slice(1), text])
  )
);

/** What a page renders: its text plus the data its blocks list. */
export interface PageData {
  cohorts: Cohort[];
  page: PageContent;
  programs: Program[];
  testimonials: Testimonial[];
}

/**
 * The page in `locale`, or its Spanish text while the translation does not
 * exist (the page marks it `lang="es-MX"`). Cohorts are the ones still
 * upcoming on `now`.
 */
export function pageData(id: string, locale: Locale, now: Date): PageData {
  const page =
    content.pages.find((p) => p.id === id && p.locale === locale) ??
    content.pages.find((p) => p.id === id && p.locale === "es");
  if (!page) {
    // An id no route uses (anyone can call the server function): a 404.
    throw notFound();
  }
  return {
    page,
    programs: content.programs,
    cohorts: upcomingCohorts(content.cohorts, now),
    testimonials: content.testimonials,
  };
}
