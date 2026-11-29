import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ContentFiles } from "./load.ts";
import { loadContent } from "./load.ts";

/**
 * `content/**` from disk, for Node: vite.config.ts (fail the build early,
 * list the pages to prerender), the Docs/Sheet sync, and the build scripts
 * of briefs 03 and 06. The Worker gets the same files inlined (`bundled.ts`).
 */
export function readContentFiles(root: string = process.cwd()): ContentFiles {
  const paths = globSync("content/**/*.{md,json}", { cwd: root });
  return Object.fromEntries(
    paths
      .map((path) => path.split("\\").join("/"))
      .sort()
      .map((path) => [path, readFileSync(join(root, path), "utf8")])
  );
}

/** The validated content on disk. Throws a ContentError if any is invalid. */
export function readContent(root?: string) {
  return loadContent(readContentFiles(root));
}
