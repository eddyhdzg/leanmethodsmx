import type { z } from "zod";
import type { Block, OutlineSection } from "./markdown.ts";
import {
  firstLink,
  linkTargets,
  outline,
  paragraphs,
  parseMarkdown,
  sectionTitles,
} from "./markdown.ts";
import type {
  Cohort,
  Locale,
  Page,
  Program,
  Sources,
  Testimonial,
} from "./schema.ts";
import {
  CohortSchema,
  PageSchema,
  ProgramSchema,
  SourcesSchema,
  TestimonialSchema,
} from "./schema.ts";

/**
 * Validates everything under `content/` and returns it typed. Every problem
 * is collected and reported at once, each with its file and field (or line),
 * so `pnpm build`, `pnpm test` and the Docs/Sheet sync fail with the same
 * readable list.
 *
 * Pure: it takes the files' text. `read-content.ts` reads them from disk
 * (scripts, vite.config.ts) and `bundled.ts` inlines them into the Worker.
 * Imports carry their `.ts` extension so Node can run it without a bundler.
 */

/** Content files by repo path (`content/es/inicio.md`) to their text. */
export type ContentFiles = Record<string, string>;

export interface PageContent extends Page {
  blocks: Block[];
}

export interface Content {
  cohorts: Cohort[];
  pages: PageContent[];
  programs: Program[];
  sources: Sources;
  testimonials: Testimonial[];
}

export class ContentError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(
      `Invalid content (${problems.length}):\n${problems.map((p) => `  - ${p}`).join("\n")}`
    );
    this.name = "ContentError";
    this.problems = problems;
  }
}

const FRONT_MATTER = /^---\n(?<head>(?:[a-z]+: .*\n)*)---\n(?<body>[\s\S]*)$/u;
const FIELD = /^(?<key>[a-z]+): (?<value>.*)$/u;
const PAGE_FILE = /^content\/(?<locale>es|en)\/(?<id>[^/]+)\.md$/u;
const FIELDS = new Set(["title", "description", "updated"]);
const LEADING_DOT = /^\./u;
// The repo is public: contact details come from PUBLIC_CONTACT, never from
// the text (a pasted address in a Doc would otherwise be committed).
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/u;
const PHONE_LIKE = /\+?\d[\d\s().-]{6,}\d/gu;
const NOT_A_DIGIT = /\D/gu;
const PRIVATE_DATA =
  "an email address or phone number: the site shows contact details from PUBLIC_CONTACT, never from the text";

/** Whether `text` holds an email address or a 10+ digit phone number. */
export function hasContactData(text: string): boolean {
  const phones = text.match(PHONE_LIKE) ?? [];
  return (
    EMAIL.test(text) ||
    phones.some((match) => match.replace(NOT_A_DIGIT, "").length >= 10)
  );
}

/** `[2].hours`, `pages[0].path`, from a Zod issue path. */
function where(path: readonly PropertyKey[]): string {
  return path
    .map((key) => (typeof key === "number" ? `[${key}]` : `.${String(key)}`))
    .join("")
    .replace(LEADING_DOT, "");
}

function zodProblems(file: string, error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const field = where(issue.path);
    return `${file}${field ? ` ${field}` : ""}: ${issue.message}`;
  });
}

function parseJson<T>(
  files: ContentFiles,
  file: string,
  schema: z.ZodType<T>,
  problems: string[]
): T | null {
  const raw = files[file];
  if (raw === undefined) {
    problems.push(`${file}: missing`);
    return null;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    problems.push(`${file}: not valid JSON (${String(error)})`);
    return null;
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    problems.push(...zodProblems(file, parsed.error));
    return null;
  }
  return parsed.data;
}

/** Accent- and case-blind, so "Contenidos por Módulo" counts. */
function sameHeading(a: string, b: string): boolean {
  const fold = (text: string) =>
    text
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/\s+/gu, " ")
      .trim()
      .toLowerCase();
  return fold(a) === fold(b);
}

interface PageSource {
  id: string;
  path: string;
  sections: string[];
}

function splitFrontMatter(file: string, raw: string, problems: string[]) {
  const match = FRONT_MATTER.exec(raw.replaceAll("\r\n", "\n"));
  if (!match?.groups) {
    problems.push(
      `${file}: start with a front matter block (---, then title:, description: and updated:, then ---)`
    );
    return null;
  }
  const head = match.groups.head ?? "";
  const fields: Record<string, string> = {};
  for (const line of head.split("\n").filter(Boolean)) {
    const field = FIELD.exec(line)?.groups;
    if (field?.key && FIELDS.has(field.key)) {
      fields[field.key] = field.value ?? "";
    } else {
      problems.push(`${file}: unknown front matter line "${line}"`);
    }
  }
  // The body starts after the two fences and the field lines.
  const bodyLine = head.split("\n").length + 2;
  return { fields, body: match.groups.body ?? "", bodyLine };
}

/** The home's photo tiles (src/components/content/home-page.tsx): one per method. */
const HOME_METHODS = 3;

/** The photo tiles' section: three `###` methods, each with a paragraph. */
function methodProblems(methods: OutlineSection | undefined): string[] {
  const parts = methods?.parts ?? [];
  const tiles = parts.filter((part) => paragraphs(part.blocks).length > 0);
  if (parts.length === HOME_METHODS && tiles.length === HOME_METHODS) {
    return [];
  }
  return [
    `"## ${methods?.heading.text ?? ""}" needs ${HOME_METHODS} ### methods, each with a paragraph: one per photo tile`,
  ];
}

/** A card's section: a `###` with a paragraph and a link to a site page. */
function cardProblems(
  section: OutlineSection,
  knownPaths: Set<string>
): string[] {
  const [part] = section.parts;
  const path = firstLink(part?.blocks ?? [])?.href.split("#")[0] ?? "";
  if (part && paragraphs(part.blocks).length > 0 && knownPaths.has(path)) {
    return [];
  }
  return [
    `"## ${section.heading.text}" needs a ### with a paragraph and a link to a page of this site (its card and button)`,
  ];
}

/**
 * What the home lays out from its text (home-page.tsx), as problems: two
 * paragraphs before the first `##` (the hero's line, the statement), the
 * photo tiles' methods under the first `##`, a card under each other one.
 */
function homeProblems(blocks: Block[], knownPaths: Set<string>): string[] {
  const { intro, sections } = outline(blocks);
  const [methods, ...cards] = sections;
  const introProblems =
    paragraphs(intro).length === 2
      ? []
      : [
          "write two paragraphs before the first ## (the hero's line, then the statement)",
        ];
  return [
    ...introProblems,
    ...methodProblems(methods),
    ...cards.flatMap((section) => cardProblems(section, knownPaths)),
  ];
}

function checkBody(
  file: string,
  blocks: Block[],
  source: PageSource,
  knownPaths: Set<string>,
  problems: string[]
) {
  if (source.id === "inicio") {
    for (const problem of homeProblems(blocks, knownPaths)) {
      problems.push(`${file}: ${problem}`);
    }
  }
  const titles = sectionTitles(blocks);
  for (const section of source.sections) {
    if (!titles.some((title) => sameHeading(title, section))) {
      problems.push(`${file}: missing the section heading "## ${section}"`);
    }
  }
  for (const href of linkTargets(blocks)) {
    const path = href.split("#")[0] ?? "";
    if (href.startsWith("/") && !knownPaths.has(path)) {
      problems.push(`${file}: link to "${href}", which is not a page`);
    }
  }
}

function parsePage(
  file: string,
  raw: string,
  locale: Locale,
  source: PageSource,
  knownPaths: Set<string>,
  problems: string[]
): PageContent | null {
  const split = splitFrontMatter(file, raw, problems);
  if (!split) {
    return null;
  }
  const { blocks, issues } = parseMarkdown(split.body, split.bodyLine);
  for (const issue of issues) {
    problems.push(`${file}:${issue.line}: ${issue.message}`);
  }
  for (const [index, line] of raw.split("\n").entries()) {
    if (hasContactData(line)) {
      problems.push(`${file}:${index + 1}: ${PRIVATE_DATA}`);
    }
  }
  const page = PageSchema.safeParse({
    id: source.id,
    locale,
    path: source.path,
    body: split.body,
    ...split.fields,
  });
  if (!page.success) {
    problems.push(...zodProblems(file, page.error));
    return null;
  }
  checkBody(file, blocks, source, knownPaths, problems);
  return { ...page.data, blocks };
}

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

/**
 * sources.json against itself and content/es: each page listed once, with
 * its Spanish file and a `docs` key. The key is required even while the Doc
 * does not exist (null), so /admin lists every page's Doc.
 */
function checkSources(
  files: ContentFiles,
  sources: Sources,
  problems: string[]
) {
  const pageIds = new Set(sources.pages.map((page) => page.id));
  const docIds = new Set(Object.keys(sources.docs));
  for (const id of duplicates(sources.pages.map((page) => page.id))) {
    problems.push(`content/sources.json: page id "${id}" is listed twice`);
  }
  for (const path of duplicates(sources.pages.map((page) => page.path))) {
    problems.push(`content/sources.json: path "${path}" is listed twice`);
  }
  for (const id of docIds) {
    if (!pageIds.has(id)) {
      problems.push(`content/sources.json docs.${id}: not a page in pages`);
    }
  }
  for (const id of pageIds) {
    if (!docIds.has(id)) {
      problems.push(
        `content/sources.json docs.${id}: missing (null until its Doc exists)`
      );
    }
  }
  for (const page of sources.pages) {
    if (files[`content/es/${page.id}.md`] === undefined) {
      problems.push(
        `content/es/${page.id}.md: missing (listed in content/sources.json)`
      );
    }
  }
}

function parsePages(
  files: ContentFiles,
  sources: Sources,
  problems: string[]
): PageContent[] {
  checkSources(files, sources, problems);
  const byId = new Map(sources.pages.map((page) => [page.id, page]));
  const knownPaths = new Set(sources.pages.map((page) => page.path));
  const pages: PageContent[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const match = PAGE_FILE.exec(file)?.groups;
    if (!(match?.id && match.locale)) {
      continue;
    }
    const source = byId.get(match.id);
    if (!source) {
      problems.push(`${file}: not a page in content/sources.json`);
      continue;
    }
    const locale = match.locale === "en" ? "en" : "es";
    const page = parsePage(file, raw, locale, source, knownPaths, problems);
    if (page) {
      pages.push(page);
    }
  }
  return pages;
}

function checkReferences(
  programs: Program[],
  cohorts: Cohort[],
  problems: string[]
) {
  for (const slug of duplicates(programs.map((program) => program.slug))) {
    problems.push(`content/programs.json: program "${slug}" is listed twice`);
  }
  const slugs = new Set(programs.map((program) => program.slug));
  for (const [index, cohort] of cohorts.entries()) {
    if (!slugs.has(cohort.program)) {
      problems.push(
        `content/cohorts.json [${index}].program: "${cohort.program}" is not in content/programs.json`
      );
    }
  }
}

/** A row with an email or phone anywhere in it is a problem. */
function checkRows(file: string, rows: readonly object[], problems: string[]) {
  for (const [index, row] of rows.entries()) {
    if (hasContactData(JSON.stringify(row))) {
      problems.push(`${file} [${index}]: ${PRIVATE_DATA}`);
    }
  }
}

/** Throws a ContentError listing every problem, or returns the content. */
export function loadContent(files: ContentFiles): Content {
  const problems: string[] = [];
  const sources = parseJson(
    files,
    "content/sources.json",
    SourcesSchema,
    problems
  );
  const programs = parseJson(
    files,
    "content/programs.json",
    ProgramSchema.array(),
    problems
  );
  const cohorts = parseJson(
    files,
    "content/cohorts.json",
    CohortSchema.array(),
    problems
  );
  const testimonials =
    parseJson(
      files,
      "content/testimonials.json",
      TestimonialSchema.array(),
      problems
    ) ?? [];
  const pages = sources ? parsePages(files, sources, problems) : [];
  // The Sheet's free text too: a pasted number would be committed.
  checkRows("content/testimonials.json", testimonials, problems);
  checkRows("content/programs.json", programs ?? [], problems);
  checkRows("content/cohorts.json", cohorts ?? [], problems);
  // Cross-file checks only between files that parsed: one broken file is
  // one problem, not one per row that points at it.
  if (programs && cohorts) {
    checkReferences(programs, cohorts, problems);
  }
  if (!(sources && programs && cohorts) || problems.length > 0) {
    throw new ContentError(problems);
  }
  return { sources, pages, programs, cohorts, testimonials };
}
