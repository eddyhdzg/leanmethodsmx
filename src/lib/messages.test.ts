import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

// The catalogs Paraglide compiles (messages/<locale>.json). A key in one
// language only would show its name, or nothing, in the other: every UI
// string a person reads exists in both, with the same placeholders.

const Catalog = z.record(z.string(), z.string());
const PLACEHOLDER = /\{(?<name>\w+)\}/gu;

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
});
