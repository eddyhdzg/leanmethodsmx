// Relative imports with extensions: vite.config.ts runs this at build time.
import { upcomingCohorts } from "../../content/cohort.ts";
import { coverageText } from "../../content/program-matrix.ts";
import type {
  Cohort,
  Locale,
  Modality,
  Page,
  Program,
  ProgramMatrix,
} from "../../content/schema.ts";
import { normalize } from "./normalize.ts";
import type { SearchDoc, SearchIndex } from "./score.ts";
import { isPublicPath } from "./score.ts";

/** What the index reads from the content layer (`readContent()`). */
export interface IndexedContent {
  cohorts: readonly Cohort[];
  /** The program table (content/program-matrix.json): one entry of its own. */
  matrix?: ProgramMatrix;
  pages: readonly Page[];
  programs: readonly Program[];
}

/** The catalog strings a doc prints, in the index's locale. */
export interface IndexLabels {
  /** "Del 3 de marzo de 2027 al 2 de junio de 2027", from two calendar days. */
  dates: (start: string, end: string) => string;
  /** "54 horas". */
  hours: (hours: number) => string;
  /** The program table's entry: its title, and words it answers to. */
  matrix: { title: string; words: string };
  modality: Record<Modality, string>;
}

/** Where program results lead while a program has no page of its own. */
const TRAINING_PATH = "/entrenamiento";
/** Where the program table's entry leads: the page that explains it. */
const MATRIX_PATH = "/entrenamiento/que-programa-elegir";
const H2 = /^## +(?<heading>.+)$/gmu;
const SEPARATOR = " · ";

function headings(body: string): string {
  return [...body.matchAll(H2)]
    .map((match) => match.groups?.heading ?? "")
    .join(" ");
}

function pageDoc(page: Page): SearchDoc {
  return {
    kind: "page",
    path: page.path,
    title: page.title,
    snippet: page.description,
    match: {
      title: normalize(page.title),
      headings: normalize(headings(page.body)),
      text: normalize(`${page.description} ${page.path}`),
    },
    end: null,
  };
}

/**
 * A program, at its own page when it has one. That page is matched here, not
 * as a page doc too, so the palette lists it once, under Programas.
 */
function programDoc(
  program: Program,
  page: Page | undefined,
  labels: IndexLabels
): SearchDoc {
  const facts = [
    labels.hours(program.hours),
    ...program.modalities.map((modality) => labels.modality[modality]),
  ].join(SEPARATOR);
  const snippet = `${facts}. ${program.summary}`;
  const pageText = page ? `${page.title} ${page.description} ${page.path}` : "";
  return {
    kind: "program",
    path: page?.path ?? TRAINING_PATH,
    title: program.name,
    snippet,
    match: {
      title: normalize(program.name),
      headings: page ? normalize(headings(page.body)) : "",
      text: normalize(`${snippet} ${pageText}`),
    },
    end: null,
  };
}

/**
 * The program table as one entry: each program's covered phases, so "yellow
 * belt lean" or "upgrade" find it, and the words it goes by ("matriz").
 */
function matrixDoc(matrix: ProgramMatrix, labels: IndexLabels): SearchDoc {
  const cells = coverageText(matrix).join(" ");
  return {
    kind: "page",
    path: MATRIX_PATH,
    title: labels.matrix.title,
    snippet: cells,
    match: {
      title: normalize(labels.matrix.title),
      headings: "",
      text: normalize(`${cells} ${labels.matrix.words}`),
    },
    end: null,
  };
}

function cohortDoc(
  cohort: Cohort,
  program: Program,
  path: string,
  labels: IndexLabels
): SearchDoc {
  const place = [labels.modality[cohort.modality], cohort.city]
    .filter(Boolean)
    .join(", ");
  const snippet = [labels.dates(cohort.start, cohort.end), place].join(
    SEPARATOR
  );
  return {
    kind: "cohort",
    path,
    title: program.name,
    snippet,
    match: {
      title: normalize(program.name),
      headings: "",
      text: normalize(snippet),
    },
    end: cohort.end,
  };
}

/**
 * The index for one locale: its pages (title, `##` headings, summary, URL),
 * the program table, every program and the cohorts still upcoming on `now`. A program leads to
 * the page whose id is its slug (brief 02's program pages), which it stands
 * for in the index, else to /entrenamiento; a cohort leads where its program
 * does. Nothing under /admin or /api is ever indexed.
 */
export function buildSearchIndex(
  content: IndexedContent,
  locale: Locale,
  labels: IndexLabels,
  now: Date
): SearchIndex {
  // By path in code-point order (the same on every machine), so the home
  // comes first and each section groups its pages.
  const pages = content.pages
    .filter((page) => page.locale === locale && isPublicPath(page.path))
    .sort((a, b) => Number(a.path > b.path) - Number(a.path < b.path));
  const pageOf = (program: Program) =>
    pages.find((page) => page.id === program.slug);
  const pathOf = (program: Program) => pageOf(program)?.path ?? TRAINING_PATH;
  const programPaths = new Set(
    content.programs.flatMap((program) => pageOf(program)?.path ?? [])
  );
  const programs = new Map(
    content.programs.map((program) => [program.slug, program])
  );
  const cohorts = upcomingCohorts(content.cohorts, now).flatMap((cohort) => {
    const program = programs.get(cohort.program);
    return program ? [cohortDoc(cohort, program, pathOf(program), labels)] : [];
  });
  const matrix =
    content.matrix && pages.some((page) => page.path === MATRIX_PATH)
      ? [matrixDoc(content.matrix, labels)]
      : [];
  return {
    locale,
    docs: [
      ...pages.filter((page) => !programPaths.has(page.path)).map(pageDoc),
      ...matrix,
      ...content.programs.map((program) =>
        programDoc(program, pageOf(program), labels)
      ),
      ...cohorts,
    ],
  };
}
