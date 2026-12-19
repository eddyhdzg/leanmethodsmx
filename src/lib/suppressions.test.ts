import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// AGENTS.md: no eslint-disable, biome-ignore or oxlint-disable. Biome and
// oxlint refuse `any`, `!`, `as` and @ts- comments themselves, but a
// suppression comment is how a rule stops refusing, so none may exist in
// code that ships, builds or tests the site. Generated files are the tools'
// own (TanStack writes its route tree with one).

const SELF = "src/lib/suppressions.test.ts";
const GENERATED = /^src\/paraglide\/|routeTree\.gen\.ts$/u;
const SUPPRESSION = /\b(?:eslint-disable|oxlint-disable|biome-ignore)\b/u;

describe("lint suppressions", () => {
  it("appear in no source file", () => {
    const files = globSync([
      "{src,scripts,e2e,test,project.inlang}/**/*.{ts,tsx,mjs,js}",
      "*.{ts,mjs}",
    ]).filter((file) => file !== SELF && !GENERATED.test(file));
    expect(files.length).toBeGreaterThan(100);
    const suppressed = files.filter((file) =>
      SUPPRESSION.test(readFileSync(file, "utf8"))
    );
    expect(suppressed).toEqual([]);
  });
});
