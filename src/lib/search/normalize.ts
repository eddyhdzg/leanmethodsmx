/**
 * The one form the index and every query are compared in: lowercase, NFD
 * with the diacritics stripped, punctuation turned into single spaces. So
 * "Planeación estratégica" and "planeacion  estrategica" are the same text.
 */
const DIACRITICS = /\p{Diacritic}/gu;
const NOT_A_WORD = /[^\p{L}\p{N}]+/gu;

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .toLowerCase()
    .replace(NOT_A_WORD, " ")
    .trim();
}

/**
 * Words too common to tell two pages apart, dropped from a query (never from
 * the index) unless nothing else is left: "cursos de black belt" searches
 * for "cursos black belt".
 */
const STOPWORDS = new Set([
  "a",
  "al",
  "and",
  "con",
  "de",
  "del",
  "el",
  "en",
  "for",
  "in",
  "la",
  "las",
  "los",
  "of",
  "para",
  "por",
  "the",
  "to",
  "un",
  "una",
  "y",
]);

/** A query's words, normalized, without stopwords and repeats. */
export function queryTerms(query: string): string[] {
  const words = [...new Set(normalize(query).split(" ").filter(Boolean))];
  const kept = words.filter((word) => !STOPWORDS.has(word));
  return kept.length > 0 ? kept : words;
}
