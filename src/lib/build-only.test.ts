import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

// sharp (behind vite-imagetools' `?picture` images and the OG cards) and
// fontkit run at build time only; scripts/check-seo.ts fails CI when one
// shows up in the Worker or a client bundle. This keeps them out of the
// packages runtime code could import at all.
const PackageJson = z.object({
  dependencies: z.record(z.string(), z.string()),
  devDependencies: z.record(z.string(), z.string()),
});
const BUILD_ONLY = ["sharp", "vite-imagetools", "imagetools-core", "fontkit"];

describe("build-time packages", () => {
  it("are devDependencies, never runtime ones", () => {
    const pkg = PackageJson.parse(
      JSON.parse(readFileSync("package.json", "utf8"))
    );
    expect(BUILD_ONLY.filter((name) => name in pkg.dependencies)).toEqual([]);
    expect(pkg.devDependencies).toHaveProperty("vite-imagetools");
  });
});
