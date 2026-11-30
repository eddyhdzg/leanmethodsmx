import { redirectTarget } from "../lib/redirects.ts";
import type { Cohort, Modality, ProgramFile, Testimonial } from "./schema.ts";

/**
 * Google Docs and Sheets, as content: pure mappings, so they are tested
 * without Google. scripts/sync-content.ts fetches the data, runs these, then
 * validates the result like every build (load.ts) before writing it.
 *
 * Every problem names where to fix it: the Doc and heading, or the Sheet tab,
 * row and column. Dad reads these messages (CONTRIBUTING.md).
 */

export type SheetValues = readonly (readonly unknown[])[];

export interface Mapped<T> {
  data: T;
  problems: string[];
}

const DIACRITICS = /\p{Diacritic}/gu;
const SPACES = /\s+/gu;
const LIST_SEPARATOR = /\s*(?:,|;|\/|\so\s|\sy\s)\s*/u;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const DASHES = /[–—]/gu;

/** Accents, case and spacing aside: "Módulos " → "modulos". */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .replace(SPACES, " ")
    .trim()
    .toLowerCase();
}

function cell(row: readonly unknown[], index: number): string {
  const value = row[index];
  return value === undefined || value === null ? "" : String(value).trim();
}

/** A Sheets date: a serial day number (unformatted) or `YYYY-MM-DD` text. */
export function sheetDate(value: string): string | null {
  const serial = Number(value);
  if (value !== "" && Number.isFinite(serial)) {
    // Day 0 of a Google Sheet is 1899-12-30.
    const day = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 864e5);
    return day.toISOString().slice(0, 10);
  }
  return ISO_DATE.test(value) ? value : null;
}

const MODALITIES: Record<string, Modality> = {
  "en linea": "online",
  online: "online",
  virtual: "online",
  presencial: "in-person",
  hibrido: "hybrid",
  hibrida: "hybrid",
  mixto: "hybrid",
};

/** "Presencial o en línea" → ["in-person", "online"]. */
export function modalities(text: string): Modality[] | null {
  const found = fold(text)
    .split(LIST_SEPARATOR)
    .filter(Boolean)
    .map((word) => MODALITIES[word]);
  if (found.length === 0 || found.some((m) => m === undefined)) {
    return null;
  }
  return [...new Set(found.filter((m): m is Modality => m !== undefined))];
}

interface Table {
  /** Column index by folded header. */
  columns: Map<string, number>;
  rows: { number: number; values: readonly unknown[] }[];
}

/** Header row first; blank rows dropped; row numbers as the Sheet shows. */
function table(
  tab: string,
  values: SheetValues,
  required: string[],
  problems: string[]
): Table {
  const [header = [], ...rest] = values;
  const columns = new Map(
    header.map((name, index) => [fold(String(name)), index])
  );
  for (const name of required) {
    if (!columns.has(fold(name))) {
      problems.push(`Sheet tab ${tab}: missing the column "${name}"`);
    }
  }
  const rows = rest
    .map((row, index) => ({ number: index + 2, values: row }))
    .filter((row) => row.values.some((value) => String(value ?? "").trim()));
  return { columns, rows };
}

function reader(sheet: Table, row: readonly unknown[]) {
  return (name: string) => cell(row, sheet.columns.get(fold(name)) ?? -1);
}

const PROGRAM_COLUMNS = ["slug", "programa", "horas", "modalidades"];

/**
 * Programas: slug, programa, horas, modalidades, módulos (resumen and fuente
 * stay: a card's summary is the first sentence of the program's page).
 */
export function programsFromSheet(values: SheetValues): Mapped<ProgramFile[]> {
  const problems: string[] = [];
  const sheet = table("Programas", values, PROGRAM_COLUMNS, problems);
  const data = sheet.rows.map(({ number, values: row }): ProgramFile => {
    const get = reader(sheet, row);
    const where = `Sheet tab Programas, row ${number}`;
    const found = modalities(get("modalidades"));
    if (!found) {
      problems.push(
        `${where}: modalidades "${get("modalidades")}" must be En línea, Presencial or Híbrido`
      );
    }
    return {
      slug: get("slug"),
      name: get("programa"),
      hours: Number(get("horas")),
      modalities: found ?? [],
      modules: get("módulos") ? Number(get("módulos")) : null,
    };
  });
  return { data, problems };
}

/** Fechas: programa, horas, formato, inicio, fin, ciudad, modalidad, estado. */
export function cohortsFromSheet(
  values: SheetValues,
  programs: readonly ProgramFile[]
): Mapped<Cohort[]> {
  const problems: string[] = [];
  const columns = ["programa", "inicio", "fin", "modalidad", "estado"];
  const sheet = table("Fechas", values, columns, problems);
  const bySlugOrName = (text: string) =>
    programs.find(
      (program) =>
        fold(program.slug) === fold(text) || fold(program.name) === fold(text)
    );
  const data = sheet.rows.map(({ number, values: row }): Cohort => {
    const get = reader(sheet, row);
    const where = `Sheet tab Fechas, row ${number}`;
    const program = bySlugOrName(get("programa"));
    const start = sheetDate(get("inicio"));
    const end = sheetDate(get("fin"));
    const modality = modalities(get("modalidad"))?.[0];
    if (!program) {
      problems.push(
        `${where}: programa "${get("programa")}" is not in the Programas tab`
      );
    }
    if (!start) {
      problems.push(`${where}: inicio "${get("inicio")}" is not a date`);
    }
    if (!end) {
      problems.push(`${where}: fin "${get("fin")}" is not a date`);
    }
    if (!modality) {
      problems.push(
        `${where}: modalidad "${get("modalidad")}" must be En línea, Presencial or Híbrido`
      );
    }
    return {
      program: program?.slug ?? get("programa"),
      start: start ?? get("inicio"),
      end: end ?? get("fin"),
      city: get("ciudad") || null,
      modality: modality ?? "online",
      hours: get("horas") ? Number(get("horas")) : null,
      format: get("formato") || null,
      status: get("estado") || null,
    };
  });
  return { data, problems };
}

export interface SheetTestimonial extends Omit<Testimonial, "photo"> {
  /** `foto_url`, downloaded by the script into public/testimonios. */
  photoUrl: string | null;
}

/**
 * Testimonios: nombre, puesto, empresa, texto, foto_url, permiso. Only rows
 * with `permiso = sí` are kept: the others never leave the Sheet.
 */
export function testimonialsFromSheet(
  values: SheetValues
): Mapped<SheetTestimonial[]> {
  const problems: string[] = [];
  const columns = ["nombre", "texto", "permiso"];
  const sheet = table("Testimonios", values, columns, problems);
  const data = sheet.rows.flatMap(({ values: row }): SheetTestimonial[] => {
    const get = reader(sheet, row);
    if (fold(get("permiso")) !== "si") {
      return [];
    }
    return [
      {
        name: get("nombre"),
        role: get("puesto") || null,
        company: get("empresa") || null,
        text: get("texto"),
        photoUrl: get("foto_url") || null,
      },
    ];
  });
  return { data, problems };
}

/* ----------------------------------------------------------- Google Docs */

interface TextRun {
  content?: string;
  textStyle?: { bold?: boolean; italic?: boolean; link?: { url?: string } };
}

interface DocParagraph {
  bullet?: { listId?: string; nestingLevel?: number };
  elements?: { textRun?: TextRun; inlineObjectElement?: unknown }[];
  paragraphStyle?: { namedStyleType?: string };
}

/** The parts of a Docs API `documents.get` response this reads. */
export interface GoogleDoc {
  body?: {
    content?: { paragraph?: DocParagraph; table?: unknown }[];
  };
  lists?: Record<
    string,
    {
      listProperties?: { nestingLevels?: { glyphType?: string }[] };
    }
  >;
  title?: string;
}

export interface DocPage {
  body: string;
  description: string;
  problems: string[];
  sections: string[];
  title: string;
}

const ORDERED_GLYPHS = new Set([
  "DECIMAL",
  "ZERO_DECIMAL",
  "ALPHA",
  "UPPER_ALPHA",
  "ROMAN",
  "UPPER_ROMAN",
]);
const HEADING_MARK: Record<string, string> = {
  HEADING_2: "##",
  HEADING_3: "###",
  HEADING_4: "####",
  HEADING_5: "####",
  HEADING_6: "####",
};
const SITE_URL =
  /^https?:\/\/(?:www\.)?(?:leanmethods\.com\.mx|leanmethodsmx(?:-pr-\d+)?\.eddyhdzg\.workers\.dev)(?<path>\/[^?#]*)?(?<hash>#[\w-]+)?$/u;
const EDGE_SPACE = /^(?<before>\s*)(?<core>.*?)(?<after>\s*)$/su;
const TRAILING_SLASH = /(?<=.)\/$/u;
const BLANK_LINES = /\n{3,}/gu;
// Shift+Enter: the Docs API's line break inside a paragraph, U+000B. The
// Markdown subset has none, and a paragraph's lines join with a space anyway.
const SOFT_BREAK = "\v";

/**
 * A link to this site becomes a site path, so the build can check it. Until
 * the domain moves (M4) leanmethods.com.mx serves WordPress, so a link copied
 * from it goes where the Worker's 301 sends that old URL.
 */
function siteHref(url: string): string {
  const match = SITE_URL.exec(url)?.groups;
  if (!match) {
    return url;
  }
  const hash = match.hash ?? "";
  const moved = redirectTarget(new URL(url));
  if (moved) {
    return moved.includes("#") ? moved : `${moved}${hash}`;
  }
  const path = (match.path ?? "/").replace(TRAILING_SLASH, "");
  return `${path}${hash}`;
}

/** One text run as Markdown, its edge spaces kept outside the markers. */
function runText(run: TextRun): string {
  const text = (run.content ?? "")
    .replaceAll("\n", "")
    .replaceAll(SOFT_BREAK, " ")
    .replace(DASHES, "-");
  const parts = EDGE_SPACE.exec(text)?.groups;
  const core = parts?.core ?? "";
  if (!core) {
    return text;
  }
  const style = run.textStyle ?? {};
  let marked = core;
  if (style.italic) {
    marked = `*${marked}*`;
  }
  if (style.bold) {
    marked = `**${marked}**`;
  }
  if (style.link?.url) {
    marked = `[${marked}](${siteHref(style.link.url)})`;
  }
  return `${parts?.before ?? ""}${marked}${parts?.after ?? ""}`;
}

function paragraphText(paragraph: DocParagraph): string {
  return (paragraph.elements ?? [])
    .map((element) => (element.textRun ? runText(element.textRun) : ""))
    .join("")
    .trim();
}

function listLine(doc: GoogleDoc, paragraph: DocParagraph, text: string) {
  const level = Math.min(paragraph.bullet?.nestingLevel ?? 0, 1);
  const glyph =
    doc.lists?.[paragraph.bullet?.listId ?? ""]?.listProperties
      ?.nestingLevels?.[level]?.glyphType ?? "";
  const marker = level === 0 && ORDERED_GLYPHS.has(glyph) ? "1." : "-";
  return `${"  ".repeat(level)}${marker} ${text}`;
}

interface DocState {
  description: string;
  lines: string[];
  problems: string[];
  sections: string[];
  title: string;
}

const TITLE_STYLES = new Set(["TITLE", "HEADING_1"]);

/** Title, Subtitle or a stray Title: whether the paragraph was one. */
function addFrontMatter(state: DocState, style: string, text: string): boolean {
  if (TITLE_STYLES.has(style) && !state.title) {
    state.title = text;
  } else if (style === "SUBTITLE" && !state.description) {
    state.description = text;
  } else if (TITLE_STYLES.has(style)) {
    state.problems.push(
      `"${text}" uses a Title or Heading 1 style: use Heading 2 for a section`
    );
  } else {
    return false;
  }
  return true;
}

function addParagraph(
  doc: GoogleDoc,
  state: DocState,
  paragraph: DocParagraph
) {
  const style = paragraph.paragraphStyle?.namedStyleType ?? "NORMAL_TEXT";
  const text = paragraphText(paragraph);
  if (paragraph.elements?.some((element) => element.inlineObjectElement)) {
    state.problems.push("images are not supported: remove them from the Doc");
  }
  if (!text || addFrontMatter(state, style, text)) {
    return;
  }
  const mark = HEADING_MARK[style];
  if (mark) {
    state.lines.push("", `${mark} ${text}`, "");
    if (style === "HEADING_2") {
      state.sections.push(text);
    }
  } else if (paragraph.bullet) {
    state.lines.push(listLine(doc, paragraph, text));
  } else {
    state.lines.push("", text, "");
  }
}

/**
 * A page's Doc as Markdown: the Title is the page title, the Subtitle its
 * description, each Heading 2 a section. Tables and images are refused.
 */
export function docToPage(doc: GoogleDoc): DocPage {
  const state: DocState = {
    title: "",
    description: "",
    lines: [],
    sections: [],
    problems: [],
  };
  for (const block of doc.body?.content ?? []) {
    if (block.table) {
      state.problems.push("tables are not supported: use a list");
    }
    if (block.paragraph) {
      addParagraph(doc, state, block.paragraph);
    }
  }
  if (!state.title) {
    state.problems.push("no title: write it with the Title style");
  }
  if (!state.description) {
    state.problems.push(
      "no description: write it with the Subtitle style (160 characters at most)"
    );
  }
  const body = `${state.lines.join("\n").replace(BLANK_LINES, "\n\n").trim()}\n`;
  return { ...state, body };
}

/** The front matter and body a content/es/<id>.md holds. */
export function pageFile(page: DocPage, updated: string): string {
  return `---\ntitle: ${page.title}\ndescription: ${page.description}\nupdated: ${updated}\n---\n${page.body}`;
}
