import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ENGLISH_PATHS } from "@/i18n/url-patterns";

const PAGES = Object.keys(ENGLISH_PATHS).length;

/** scripts/changed-pages.ts's pages for these changed files, as CI runs it. */
function pagesFor(files: string[], featureEn = "true"): string[] {
  const out = execFileSync(process.execPath, ["scripts/changed-pages.ts"], {
    cwd: process.cwd(),
    env: { PATH: process.env.PATH ?? "", FEATURE_EN: featureEn },
    input: files.join("\n"),
    encoding: "utf8",
  });
  return out
    .split(" ")
    .map((path) => path.trim())
    .filter(Boolean);
}

describe("scripts/changed-pages.ts", () => {
  it("names a page whose text changed, in that language, in the site's order", () => {
    expect(pagesFor(["content/es/quienes-somos.md"])).toEqual([
      "/quienes-somos",
    ]);
    expect(
      pagesFor(["content/en/quienes-somos.md", "content/es/inicio.md"])
    ).toEqual(["/", "/en/about"]);
    // With English off there is no English page to show.
    expect(pagesFor(["content/en/quienes-somos.md"], "")).toEqual([]);
  });

  it("names the two pages whose cards quote a program's first sentence", () => {
    expect(pagesFor(["content/es/green-belt.md"])).toEqual([
      "/entrenamiento",
      "/entrenamiento/que-programa-elegir",
      "/entrenamiento/green-belt",
    ]);
    expect(pagesFor(["content/en/green-belt.md"])).toEqual([
      "/en/training",
      "/en/training/choose-a-program",
      "/en/training/green-belt",
    ]);
  });

  it("names every page when what they are built from changed", () => {
    expect(pagesFor(["src/components/layout/header.tsx"])).toHaveLength(
      PAGES * 2
    );
    expect(pagesFor(["content/cohorts.json"], "")).toHaveLength(PAGES);
  });

  it("names the two home pages when the screenshot tooling changed", () => {
    expect(pagesFor(["e2e/screenshots.spec.ts"])).toEqual(["/", "/en"]);
  });

  it("names none for docs, tests and the rest of the tooling", () => {
    expect(
      pagesFor([
        "README.md",
        "docs/sop/deploy.md",
        "src/lib/utils.test.ts",
        "e2e/home.spec.ts",
        ".github/workflows/ci.yml",
      ])
    ).toEqual([]);
  });
});
