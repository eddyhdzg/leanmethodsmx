// Relative imports with extensions: scripts/build-search-index.ts loads this
// graph into vite.config.ts, where the `@/` alias does not resolve.
import { isUpcoming } from "../../content/cohort.ts";
import type { Locale } from "../../content/schema.ts";
import { queryTerms } from "./normalize.ts";

/**
 * The search index (`/search/<locale>.json`, scripts/build-search-index.ts)
 * and how a query ranks it. The palette and /.well-known/search share both.
 */

export type SearchKind = "page" | "program" | "cohort";

type Field = "title" | "headings" | "text";

export interface SearchDoc {
  /** A cohort's last class day (`YYYY-MM-DD`); `null` for the rest. */
  end: string | null;
  kind: SearchKind;
  /** Normalized (normalize.ts) text to match: the title weighs most. */
  match: Record<Field, string>;
  /** Site path without the locale prefix: where the result leads. */
  path: string;
  /** The line under the title: a summary, a program's facts, a cohort's dates. */
  snippet: string;
  title: string;
}

export interface SearchIndex {
  docs: SearchDoc[];
  locale: Locale;
}

export interface SearchHit {
  doc: SearchDoc;
  /** 0 to 1; 1 is every query word, whole, in the title. */
  score: number;
}

const WEIGHTS: Record<Field, number> = { title: 3, headings: 2, text: 1 };
const FIELDS: Field[] = ["title", "headings", "text"];
/** A word that only starts with the term, as while typing "planea". */
const PREFIX = 0.75;
const KIND_ORDER: Record<SearchKind, number> = {
  page: 0,
  program: 1,
  cohort: 2,
};
const PRIVATE_PATH = /^\/(?:admin|api)(?:\/|$)/u;
const KINDS: readonly unknown[] = ["page", "program", "cohort"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isDoc(value: unknown): value is SearchDoc {
  if (!isRecord(value)) {
    return false;
  }
  const { match } = value;
  return (
    isRecord(match) &&
    KINDS.includes(value.kind) &&
    [value.path, value.title, value.snippet].every(isText) &&
    [match.title, match.headings, match.text].every(isText) &&
    (value.end === null || isText(value.end))
  );
}

/**
 * A fetched `/search/<locale>.json`, checked field by field. A guard, not
 * Zod: the palette's chunk then carries no validator, and the contact page
 * keeps the Zod build it already had to itself.
 */
export function isSearchIndex(value: unknown): value is SearchIndex {
  return (
    isRecord(value) &&
    (value.locale === "es" || value.locale === "en") &&
    Array.isArray(value.docs) &&
    value.docs.every(isDoc)
  );
}

/** /admin, /api and everything under them never reach a result. */
export function isPublicPath(path: string): boolean {
  return !PRIVATE_PATH.test(path);
}

/**
 * Every doc a query may return on `now`: public paths only, and a cohort only
 * through its last class day in Monterrey, even in an index built before.
 */
export function liveDocs(index: SearchIndex, now: Date): SearchDoc[] {
  return index.docs.filter(
    (doc) =>
      isPublicPath(doc.path) &&
      (doc.end === null || isUpcoming({ end: doc.end }, now))
  );
}

/** 1 for a whole word, PREFIX for the start of one, else 0. */
function wordFit(words: readonly string[], term: string): number {
  if (words.includes(term)) {
    return 1;
  }
  return words.some((word) => word.startsWith(term)) ? PREFIX : 0;
}

/** How many terms the doc holds, and its 0 to 1 score. */
function rate(doc: SearchDoc, terms: readonly string[]) {
  const words = FIELDS.map((field) => doc.match[field].split(" "));
  let matched = 0;
  let points = 0;
  for (const term of terms) {
    const best = Math.max(
      ...FIELDS.map(
        (field, i) => WEIGHTS[field] * wordFit(words[i] ?? [], term)
      )
    );
    matched += best > 0 ? 1 : 0;
    points += best;
  }
  return { matched, score: points / (terms.length * WEIGHTS.title) };
}

function byRank(a: SearchHit, b: SearchHit): number {
  return (
    b.score - a.score ||
    KIND_ORDER[a.doc.kind] - KIND_ORDER[b.doc.kind] ||
    a.doc.title.length - b.doc.title.length
  );
}

/**
 * The docs that hold every word of `query` (or, when none does, any of them),
 * best first. Accent and case blind; a word matches whole or as the start of
 * one. An empty query finds nothing.
 */
export function search(
  index: SearchIndex,
  query: string,
  now: Date
): SearchHit[] {
  const terms = queryTerms(query);
  if (terms.length === 0) {
    return [];
  }
  const rated = liveDocs(index, now)
    .map((doc) => ({ doc, ...rate(doc, terms) }))
    .filter((hit) => hit.matched > 0);
  const complete = rated.filter((hit) => hit.matched === terms.length);
  return (complete.length > 0 ? complete : rated)
    .map(({ doc, score }) => ({ doc, score }))
    .sort(byRank);
}
