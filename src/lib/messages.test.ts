import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

// The catalogs Paraglide compiles (messages/<locale>.json). A key in one
// language only would show its name, or nothing, in the other: every UI
// string a person reads exists in both, with the same placeholders. A key
// nothing reads is dead copy that two translators keep paying for.

const Catalog = z.record(z.string(), z.string());
const PLACEHOLDER = /\{(?<name>\w+)\}/gu;
/** Generated (Paraglide's output) or a test: neither puts copy on a page. */
const NOT_SITE_CODE = /^src\/paraglide\/|\.test\.tsx?$/u;

function catalog(locale: string): Record<string, string> {
  const { $schema: _schema, ...messages } = Catalog.parse(
    JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"))
  );
  return messages;
}

const placeholders = (text: string) =>
  [...text.matchAll(PLACEHOLDER)].map((match) => match.groups?.name).sort();

describe("messages/es.json and messages/en.json", () => {
  const es = catalog("es");
  const en = catalog("en");

  it("have the same keys", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });

  it("fill the same placeholders, and no message is blank", () => {
    for (const [key, text] of Object.entries(es)) {
      expect(text.trim(), `es ${key}`).not.toBe("");
      expect(en[key]?.trim(), `en ${key}`).not.toBe("");
      expect(placeholders(en[key] ?? ""), key).toEqual(placeholders(text));
    }
  });

  // Pages call `m.<key>()`; the search index reads its labels from the
  // catalog JSON by name (scripts/build-search-index.ts). Either way the key
  // is written out whole, so a key no file names is a key nothing shows.
  it("hold only keys the site's code reads", () => {
    const code = globSync("{src,scripts}/**/*.{ts,tsx}")
      .filter((file) => !NOT_SITE_CODE.test(file))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    const unread = Object.keys(es).filter(
      (key) => !new RegExp(`\\b${key}\\b`, "u").test(code)
    );
    expect(unread).toEqual([]);
  });
});
