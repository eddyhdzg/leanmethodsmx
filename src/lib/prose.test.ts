import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Prose that ships: the docs, the PR template, every UI string and every
// page's text. Code comments and the architecture drawings are not prose.
const SHIPPED = [
  "README.md",
  "AGENTS.md",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "content/**/*.md",
  "docs/**/*.md",
  "migrations/*.md",
  ".github/pull_request_template.md",
  "messages/*.json",
];
const DASH = /[–—]/u;

describe("shipped prose", () => {
  const files = SHIPPED.flatMap((pattern) => globSync(pattern));

  it("is found, pattern by pattern", () => {
    for (const pattern of SHIPPED) {
      expect(globSync(pattern).length, pattern).toBeGreaterThan(0);
    }
  });

  it("has no em or en dashes", () => {
    const offenders = files.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, index) =>
          DASH.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : []
        )
    );
    expect(offenders).toEqual([]);
  });
});
