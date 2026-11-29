import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { describe, expect, it } from "vitest";

// app.css keeps Tailwind out of components no page imports (`@source not`),
// so their classes never ship. That is only safe while nothing imports them:
// a page that starts using one must delete its line, or it renders unstyled.
const CSS = "src/styles/app.css";
const SKIPPED = /^@source not "(?<path>[^"]+)";$/gmu;
const SPECIFIER = /(?:from|import)\s*\(?\s*"(?<spec>[^"]+)"/gu;
const EXTENSION = /\.tsx?$/u;

const skipped = [...readFileSync(CSS, "utf8").matchAll(SKIPPED)].map((match) =>
  normalize(join(dirname(CSS), match.groups?.path ?? ""))
);

/** The repo path an import specifier in `file` points at, without extension. */
function target(file: string, spec: string): string | null {
  if (spec.startsWith("@/")) {
    return normalize(join("src", spec.slice(2)));
  }
  return spec.startsWith(".") ? normalize(join(dirname(file), spec)) : null;
}

describe("app.css", () => {
  it("skips files that exist", () => {
    expect(skipped.length).toBeGreaterThan(0);
    expect(skipped.filter((file) => !existsSync(file))).toEqual([]);
  });

  it("skips only components that nothing else imports", () => {
    const wanted = new Set(skipped.map((file) => file.replace(EXTENSION, "")));
    const importers = globSync("src/**/*.{ts,tsx}")
      .filter((file) => !skipped.includes(normalize(file)))
      .flatMap((file) =>
        [...readFileSync(file, "utf8").matchAll(SPECIFIER)]
          .map((match) => target(file, match.groups?.spec ?? ""))
          .filter(
            (path) => path !== null && wanted.has(path.replace(EXTENSION, ""))
          )
          .map((path) => `${file} imports ${path}`)
      );
    expect(importers).toEqual([]);
  });
});
