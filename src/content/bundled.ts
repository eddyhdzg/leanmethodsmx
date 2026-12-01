import "@tanstack/react-start/server-only";
import { notFound } from "@tanstack/react-router";
import { upcomingCohorts } from "./cohort";
import type { Content, PageContent } from "./load";
import { loadContent, localized } from "./load";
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

/**
 * A page as the browser gets it: its parsed `blocks`, not the Markdown they
 * came from. No component reads `body` (the agent files and the search index
 * read it here, on the server), and a prerendered page carries this data in
 * its HTML a second time, for hydration.
 */
type ShownPage = Omit<PageContent, "body">;

/**
 * The site-wide lists a page can draw beyond its own text and figures. A
 * route asks for the ones its page draws (`loadPage`); the others come
 * empty, so a page's HTML never carries data it does not show.
 */
export type Part = "cohorts" | "matrix" | "programs" | "testimonials";

/** What a page renders: its text plus the lists its route asked for. */
export interface PageData {
  cohorts: Cohort[];
  /** Which phases each program covers (/entrenamiento, ¿Qué programa elegir?). */
  matrix: ProgramMatrix | null;
  page: ShownPage;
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

/**
 * Which phases each program covers (content/program-matrix.json), its
 * levels and phases in `locale`.
 */
export function programMatrix(locale: Locale): ProgramMatrix {
  return localized(content, locale).matrix;
}

/** The first page that matches, in `locale`. Every page has both. */
function inLocale(match: (page: PageContent) => boolean, locale: Locale) {
  return content.pages.find((p) => match(p) && p.locale === locale);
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

/** The site-wide lists, each as a page carries it. */
type Lists = Pick<PageData, "cohorts" | "matrix" | "programs" | "testimonials">;

/**
 * The lists a route asked for out of `all`, the others empty and the table
 * null: every list when a caller names none, as a tab that loaded before
 * routes named theirs still does.
 */
export function pickLists(all: Lists, parts?: readonly Part[]): Lists {
  const wants = (part: Part) => parts?.includes(part) ?? true;
  return {
    cohorts: wants("cohorts") ? all.cohorts : [],
    matrix: wants("matrix") ? all.matrix : null,
    programs: wants("programs") ? all.programs : [],
    testimonials: wants("testimonials") ? all.testimonials : [],
  };
}

function shown({
  blocks,
  description,
  id,
  locale,
  path,
  title,
  updated,
}: PageContent): ShownPage {
  return { blocks, description, id, locale, path, title, updated };
}

/**
 * The page in `locale`, its figures, program names and summaries and the
 * table in that language too (the loader fails a page with no English
 * twin, so English never falls back to Spanish), with the `parts` its route
 * asked for (`pickLists`). Cohorts are the ones still upcoming on `now`.
 */
export function pageData(
  id: string,
  locale: Locale,
  now: Date,
  parts?: readonly Part[]
): PageData {
  const page = inLocale((p) => p.id === id, locale);
  if (!page) {
    // An id no route uses (anyone can call the server function): a 404.
    throw notFound();
  }
  const { matrix, programs, stats } = localized(content, locale);
  return {
    page: shown(page),
    stats: stats[page.id] ?? [],
    trail: trail(page.path, locale),
    ...pickLists(
      {
        cohorts: upcomingCohorts(content.cohorts, now),
        matrix,
        programs,
        testimonials: content.testimonials,
      },
      parts
    ),
  };
}
