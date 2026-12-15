#!/usr/bin/env node
/**
 * The pages a pull request changes, for pr-preview.yml's screenshots:
 * `node scripts/changed-pages.ts < changed-files.txt` (one path per line)
 * prints their URL paths on one line, in content/sources.json's order, or
 * nothing.
 *
 * A page's own text (`content/es/<id>.md`, or its English twin) is that
 * page, in that language. A program's page is also the two pages whose
 * cards quote its first sentence (`withSummaries`, src/content/load.ts).
 * Anything else a page is built from (the rest of content/, src/,
 * messages/, public/, the build config) can change any page, so it names
 * them all. A change to the screenshot tooling names the two home pages, so
 * the job shows it still works. Docs, tests and other tooling name none.
 * src/lib/changed-pages.test.ts runs it.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { englishPath } from "../src/i18n/url-patterns.ts";

/** A site path: never `//host`, which page.goto() would leave the preview for. */
const SitePath = z.string().regex(/^\/(?:[\w-]+(?:\/[\w-]+)*)?$/u);
const Sources = z.object({
  pages: z.array(z.object({ id: z.string(), path: SitePath })),
});
const Programs = z.array(z.object({ slug: z.string() }));

const PAGE_TEXT = /^content\/(?<locale>es|en)\/(?<id>[\w-]+)\.md$/u;
/** The pages whose certification cards show each program's summary. */
const PROGRAM_CARDS = ["entrenamiento", "que-programa-elegir"];
const BUILT_FROM =
  /^(?:content\/|src\/|messages\/|public\/|project\.inlang\/|(?:vite\.config\.ts|package\.json|pnpm-lock\.yaml)$)/u;
const TEST = /\.test\.tsx?$/u;
const TOOLING = new Set([
  "scripts/changed-pages.ts",
  "e2e/screenshots.spec.ts",
  "playwright.config.ts",
  ".github/workflows/pr-preview.yml",
]);

// FEATURE_EN read as the build reads it (src/lib/build-env.ts).
const english = ["1", "true"].includes(process.env.FEATURE_EN ?? "");
const { pages } = Sources.parse(
  JSON.parse(readFileSync("content/sources.json", "utf8"))
);
const programs = new Set(
  Programs.parse(JSON.parse(readFileSync("content/programs.json", "utf8"))).map(
    ({ slug }) => slug
  )
);

/** A Spanish page path and, with English on, its English twin. */
function withTwin(path: string): string[] {
  const twin = english ? englishPath(path) : null;
  return twin === null ? [path] : [path, twin];
}

const EVERY_PAGE = pages.flatMap(({ path }) => withTwin(path));

/** The pages page `id`'s text shows on, in Spanish or in English. */
function textPages(id: string, spanish: boolean): string[] {
  const ids = programs.has(id) ? [id, ...PROGRAM_CARDS] : [id];
  return pages
    .filter((page) => ids.includes(page.id))
    .flatMap(({ path }) => {
      const [es, en] = withTwin(path);
      const shown = spanish ? es : en;
      return shown === undefined ? [] : [shown];
    });
}

function pagesFor(file: string): string[] {
  const text = PAGE_TEXT.exec(file)?.groups;
  const page = pages.find(({ id }) => id === text?.id);
  if (text && page) {
    return textPages(page.id, text.locale === "es");
  }
  if (BUILT_FROM.test(file) && !TEST.test(file)) {
    return EVERY_PAGE;
  }
  return TOOLING.has(file) ? withTwin("/") : [];
}

const changed = new Set(
  readFileSync(0, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .flatMap(pagesFor)
);
console.log(EVERY_PAGE.filter((path) => changed.has(path)).join(" "));
