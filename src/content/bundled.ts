import "@tanstack/react-start/server-only";
import { notFound } from "@tanstack/react-router";
import { upcomingCohorts } from "./cohort";
import type { Content, PageContent } from "./load";
import { loadContent } from "./load";
import type {
  Cohort,
  Locale,
  Program,
  ProgramMatrix,
  Stat,
  Testimonial,
} from "./schema";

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

/** A page between home and another one: its title and Spanish path. */
interface Crumb {
  name: string;
  path: string;
}

/** What a page renders: its text plus the data its blocks list. */
export interface PageData {
  cohorts: Cohort[];
  /** Which phases each program covers (/entrenamiento, ¿Qué programa elegir?). */
  matrix: ProgramMatrix;
  page: PageContent;
  programs: Program[];
  /** This page's figures (content/stats.json), none for most pages. */
  stats: Stat[];
  testimonials: Testimonial[];
  /** The pages between home and this one, for its breadcrumbs. */
  trail: Crumb[];
}

/** Every page `content/` holds, in each locale it has (the agent files). */
export function contentPages(): PageContent[] {
  return content.pages;
}

/** Which phases each program covers (content/program-matrix.json). */
export function programMatrix(): ProgramMatrix {
  return content.matrix;
}

/** The first page that matches, in `locale` or else in Spanish. */
function inLocale(match: (page: PageContent) => boolean, locale: Locale) {
  return (
    content.pages.find((p) => match(p) && p.locale === locale) ??
    content.pages.find((p) => match(p) && p.locale === "es")
  );
}

/** `/entrenamiento/green-belt` is under the `/entrenamiento` page. */
function trail(path: string, locale: Locale): Crumb[] {
  const parts = path.split("/").filter(Boolean);
  return parts.slice(0, -1).flatMap((_, index) => {
    const ancestor = `/${parts.slice(0, index + 1).join("/")}`;
    const page = inLocale((p) => p.path === ancestor, locale);
    return page ? [{ name: page.title, path: ancestor }] : [];
  });
}

/**
 * The page in `locale`, or its Spanish text while the translation does not
 * exist (the page marks it `lang="es-MX"`). Cohorts are the ones still
 * upcoming on `now`.
 */
export function pageData(id: string, locale: Locale, now: Date): PageData {
  const page = inLocale((p) => p.id === id, locale);
  if (!page) {
    // An id no route uses (anyone can call the server function): a 404.
    throw notFound();
  }
  return {
    page,
    programs: content.programs,
    cohorts: upcomingCohorts(content.cohorts, now),
    matrix: content.matrix,
    stats: content.stats[page.id] ?? [],
    testimonials: content.testimonials,
    trail: trail(page.path, locale),
  };
}
