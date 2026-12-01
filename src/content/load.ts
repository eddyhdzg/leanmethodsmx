import type { z } from "zod";
import type { Block, Inline, OutlineSection } from "./markdown.ts";
import {
  firstLink,
  linkTargets,
  outline,
  paragraphs,
  parseMarkdown,
  plainText,
  sectionTitles,
} from "./markdown.ts";
import type {
  Cohort,
  Locale,
  Page,
  Program,
  ProgramFile,
  ProgramMatrix,
  ProgramMatrixFile,
  Sources,
  Stat,
  Testimonial,
} from "./schema.ts";
import {
  CohortSchema,
  FixSetSchema,
  LocaleSchema,
  PageSchema,
  ProgramFileSchema,
  ProgramMatrixSchema,
  ProgramNamesSchema,
  SourcesSchema,
  StatsSchema,
  TestimonialSchema,
} from "./schema.ts";
import type { Section } from "./sections.ts";
import { splitSections } from "./sections.ts";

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

/** What a page shows in its own language beyond its text. */
export interface Localized {
  /** The program matrix (content/program-matrix.json). */
  matrix: ProgramMatrix;
  /** Each with its name and its page's first sentence in this language. */
  programs: Program[];
  /** Each page's figures by page id (content/stats.json). */
  stats: Record<string, Stat[]>;
}

/**
 * Everything `content/` holds. The lists of `Localized` are Spanish here,
 * the base locale's, and English under `en`: `localized()` picks a page's.
 */
export interface Content extends Localized {
  cohorts: Cohort[];
  en: Localized;
  /** Every page in both languages: content/es and content/en. */
  pages: PageContent[];
  sources: Sources;
  testimonials: Testimonial[];
}

/** The lists in `locale`. */
export function localized(content: Content, locale: Locale): Localized {
  return locale === "en" ? content.en : content;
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

type PageSource = Sources["pages"][number];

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

/**
 * The photo tiles: three `###` methods before the first `##`, each with a
 * paragraph. MX puts no heading over them, so neither does the text.
 */
function methodProblems(methods: Section[]): string[] {
  const tiles = methods.filter((part) => paragraphs(part.blocks).length > 0);
  if (methods.length === HOME_METHODS && tiles.length === HOME_METHODS) {
    return [];
  }
  return [
    `write ${HOME_METHODS} ### methods before the first ##, each with a paragraph: one per photo tile`,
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
 * paragraphs before the first `###` (the hero's line, the statement), the
 * photo tiles' methods as the `###` before the first `##`, a card under
 * each `##`.
 */
function homeProblems(blocks: Block[], knownPaths: Set<string>): string[] {
  const { intro, sections: cards } = outline(blocks);
  const { lead, sections: methods } = splitSections(intro, 3);
  const introProblems =
    paragraphs(lead).length === 2
      ? []
      : [
          "write two paragraphs before the first ### (the hero's line, then the statement)",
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
  locale: Locale,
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
    if (!titles.some((title) => sameHeading(title, section[locale]))) {
      problems.push(
        `${file}: missing the section heading "## ${section[locale]}"`
      );
    }
  }
  const ids = blocks.flatMap((block) =>
    block.type === "heading" ? [block.id] : []
  );
  for (const id of new Set(duplicates(ids))) {
    problems.push(`${file}: two headings share the anchor #${id}`);
  }
  for (const href of linkTargets(blocks)) {
    const path = href.split("#")[0] ?? "";
    if (href.startsWith("/") && !knownPaths.has(path)) {
      problems.push(`${file}: link to "${href}", which is not a page`);
    }
  }
}

/**
 * The blocks with each fixed section's heading anchored at its `id`, the
 * same in both languages, not at its words' slug: `## Our roots` is
 * `#nuestras-raices`, as `## Nuestras raíces` is.
 */
function withAnchors(
  blocks: Block[],
  source: PageSource,
  locale: Locale
): Block[] {
  return blocks.map((block) => {
    const section =
      block.type === "heading" && block.depth === 2
        ? source.sections.find((s) => sameHeading(block.text, s[locale]))
        : undefined;
    return section ? { ...block, id: section.id } : block;
  });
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
  const parsed = parseMarkdown(split.body, split.bodyLine);
  const { issues } = parsed;
  const blocks = withAnchors(parsed.blocks, source, locale);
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
  checkBody(file, blocks, source, locale, knownPaths, problems);
  return { ...page.data, blocks };
}

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

/**
 * sources.json against itself and the pages: each page listed once, with
 * its Spanish and English files and a `docs` key. The key is required even
 * while the Doc does not exist (null), so /admin lists every page's Doc.
 * An English page is never left to fall back to Spanish.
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
    for (const locale of LocaleSchema.options) {
      const file = `content/${locale}/${page.id}.md`;
      if (files[file] === undefined) {
        problems.push(`${file}: missing (listed in content/sources.json)`);
      }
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
  // Spanish first, in file order, then English: content/en sorts before
  // content/es, and the base locale leads the agent files and the sitemap.
  return pages.sort(
    (a, b) => Number(a.locale === "en") - Number(b.locale === "en")
  );
}

function checkReferences(
  programs: ProgramFile[],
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

const FIX_FILE = /^content\/fixes\/[^/]+\.json$/u;

/**
 * The Spanish page files with every enabled set in content/fixes/ applied.
 * Each fix's MX text must be on its page exactly once, enabled or not.
 */
function applyFixes(files: ContentFiles, problems: string[]): ContentFiles {
  const fixed = { ...files };
  for (const file of Object.keys(files).filter((path) => FIX_FILE.test(path))) {
    const set = parseJson(files, file, FixSetSchema, problems);
    const pageFile = `content/es/${set?.page ?? ""}.md`;
    const page = fixed[pageFile];
    if (!set || page === undefined) {
      problems.push(...(set ? [`${file} page: no ${pageFile}`] : []));
      continue;
    }
    // Committed is public, on or off: no contact details in a fix either.
    if (hasContactData(JSON.stringify(set.fixes))) {
      problems.push(`${file}: ${PRIVATE_DATA}`);
    }
    let text = page;
    for (const fix of set.fixes) {
      const count = text.split(fix.mx).length - 1;
      if (count === 1 && set.enabled) {
        text = text.replace(fix.mx, () => fix.fixed);
      } else if (count !== 1) {
        problems.push(
          `${file} ${fix.id}: its mx text is on ${pageFile} ${count} times, not once`
        );
      }
    }
    fixed[pageFile] = text;
  }
  return fixed;
}

/** Whether the words hold a link, at any depth. */
function hasLink(nodes: Inline[]): boolean {
  return nodes.some(
    (node) =>
      node.type === "link" || (node.type !== "text" && hasLink(node.children))
  );
}

/** Each paragraph's and list item's words, in reading order. */
function textBlocks(blocks: Block[]): Inline[][] {
  const fromItems = (
    items: Extract<Block, { type: "list" }>["items"]
  ): Inline[][] =>
    items.flatMap((item) => [item.children, ...fromItems(item.items)]);
  return blocks.flatMap((block) => {
    if (block.type === "list") {
      return fromItems(block.items);
    }
    return block.type === "paragraph" ? [block.children] : [];
  });
}

/** Where a sentence ends: its stop, then the next one's capital. */
const SENTENCE_END = /(?<=[.!?])\s+(?=[¿¡A-ZÁÉÍÓÚÑ])/u;

/**
 * The programs in `locale`: in English each takes its English name, and
 * each its summary, the first sentence of its page in that language: its
 * first paragraph or bullet without a link (Upgrade's first paragraph links
 * its accreditors), so the cards always say what the page does.
 */
function withSummaries(
  programs: ProgramFile[],
  pages: PageContent[],
  locale: Locale,
  names: Record<string, string>,
  problems: string[]
): Program[] {
  return programs.flatMap((program) => {
    const page = pages.find(
      (p) => p.id === program.slug && p.locale === locale
    );
    const words = textBlocks(page?.blocks ?? []).find(
      (nodes) => !hasLink(nodes)
    );
    const [sentence] = plainText(words ?? [])
      .trim()
      .split(SENTENCE_END);
    if (!sentence) {
      problems.push(
        `content/${locale}/${program.slug}.md: needs a paragraph or bullet without a link, the program's summary`
      );
      return [];
    }
    const name = locale === "en" ? names[program.slug] : program.name;
    return [{ ...program, name: name ?? program.name, summary: sentence }];
  });
}

/**
 * The table in `locale`: in English its levels' and phases' English names
 * (the schema checked there is one for each), and no `en`.
 */
function matrixIn(file: ProgramMatrixFile, locale: Locale): ProgramMatrix {
  const { en, ...matrix } = file;
  if (locale === "es") {
    return matrix;
  }
  const names = new Map(
    matrix.phases.map((phase, index) => [phase, en.phases[index] ?? phase])
  );
  const english = (phase: string) => names.get(phase) ?? phase;
  const covers = Object.fromEntries(
    Object.entries(matrix.covers).map(([slug, cover]) => [
      slug,
      Object.fromEntries(
        Object.entries(cover).map(([level, covered]) => [
          level,
          covered === "all" ? covered : covered.map(english),
        ])
      ),
    ])
  );
  return {
    ...matrix,
    levels: matrix.levels.map((level) => ({
      id: level.id,
      label: en.levels[level.id] ?? level.label,
    })),
    phases: matrix.phases.map(english),
    covers,
  };
}

type StatsFile = Record<string, (Stat & { en: string })[]>;

/** The figures with their labels in `locale`. */
function statsIn(file: StatsFile, locale: Locale): Record<string, Stat[]> {
  return Object.fromEntries(
    Object.entries(file).map(([id, stats]) => [
      id,
      stats.map(({ value, label, en }) => ({
        value,
        label: locale === "en" ? en : label,
      })),
    ])
  );
}

/** Each program's English name, no more, no fewer. */
function checkNames(
  names: Record<string, string>,
  slugs: Set<string>,
  problems: string[]
) {
  const file = "content/en/programs.json";
  for (const slug of slugs) {
    if (names[slug] === undefined) {
      problems.push(`${file}: no English name for "${slug}"`);
    }
  }
  for (const slug of Object.keys(names).filter((s) => !slugs.has(s))) {
    problems.push(`${file} ${slug}: not in content/programs.json`);
  }
}

/** The matrix's, the figures' and the names' page and program references. */
function checkData(
  { matrix, stats, names }: Pick<Data, "matrix" | "stats" | "names">,
  programs: ProgramFile[],
  sources: Sources,
  problems: string[]
) {
  const slugs = new Set(programs.map((program) => program.slug));
  if (names) {
    checkNames(names, slugs, problems);
  }
  if (!(matrix && stats)) {
    return;
  }
  for (const slug of matrix.programs.filter((s) => !slugs.has(s))) {
    problems.push(
      `content/program-matrix.json programs: "${slug}" is not in content/programs.json`
    );
  }
  const pageIds = new Set(sources.pages.map((page) => page.id));
  for (const id of Object.keys(stats).filter((key) => !pageIds.has(key))) {
    problems.push(
      `content/stats.json ${id}: not a page in content/sources.json`
    );
  }
}

/** The JSON files, each checked against its schema. */
function parseData(files: ContentFiles, problems: string[]) {
  const json = <T>(file: string, schema: z.ZodType<T>) =>
    parseJson(files, file, schema, problems);
  return {
    sources: json("content/sources.json", SourcesSchema),
    programs: json("content/programs.json", ProgramFileSchema.array()),
    cohorts: json("content/cohorts.json", CohortSchema.array()),
    testimonials:
      json("content/testimonials.json", TestimonialSchema.array()) ?? [],
    stats: json("content/stats.json", StatsSchema),
    matrix: json("content/program-matrix.json", ProgramMatrixSchema),
    names: json("content/en/programs.json", ProgramNamesSchema),
  };
}

type Data = ReturnType<typeof parseData>;

/**
 * Checks between files, only between files that parsed: one broken file is
 * one problem, not one per row that points at it. The Sheet's free text
 * too: a pasted number would be committed.
 */
function crossCheck(data: Data, problems: string[]) {
  const { sources, programs, cohorts, testimonials } = data;
  checkRows("content/testimonials.json", testimonials, problems);
  checkRows("content/programs.json", programs ?? [], problems);
  checkRows("content/cohorts.json", cohorts ?? [], problems);
  if (programs && cohorts) {
    checkReferences(programs, cohorts, problems);
  }
  if (programs && sources) {
    checkData(data, programs, sources, problems);
  }
}

/** Throws a ContentError listing every problem, or returns the content. */
export function loadContent(files: ContentFiles): Content {
  const problems: string[] = [];
  const data = parseData(files, problems);
  const { sources, programs, cohorts, testimonials, stats, matrix, names } =
    data;
  const pages = sources
    ? parsePages(applyFixes(files, problems), sources, problems)
    : [];
  crossCheck(data, problems);
  // Without sources.json no page parsed: one problem, not one per program.
  const summaries = (locale: Locale) =>
    sources
      ? withSummaries(programs ?? [], pages, locale, names ?? {}, problems)
      : [];
  const spanish = summaries("es");
  const english = summaries("en");
  if (
    !(sources && programs && cohorts && stats && matrix && names) ||
    problems.length > 0
  ) {
    throw new ContentError(problems);
  }
  return {
    sources,
    pages,
    programs: spanish,
    cohorts,
    testimonials,
    stats: statsIn(stats, "es"),
    matrix: matrixIn(matrix, "es"),
    en: {
      programs: english,
      stats: statsIn(stats, "en"),
      matrix: matrixIn(matrix, "en"),
    },
  };
}
