/**
 * The agent files' content types, and the build's `_headers` that serves the
 * prerendered copies with them. The asset router answers those files before
 * the Worker runs, with the bare type of the extension (`text/plain`, no
 * charset, for an accented Spanish llms.txt), so a rule per file sets it.
 *
 * Imports nothing: scripts/og-images.ts (in the build) and
 * scripts/check-seo.ts load it in plain Node, and agent-files.ts answers the
 * same types from the Worker.
 */

const TEXT = "text/plain; charset=utf-8";

/** The four agent files, by path; vite.config.ts prerenders the same list. */
export const FILE_TYPES = {
  "/robots.txt": TEXT,
  "/sitemap.xml": "application/xml; charset=utf-8",
  "/llms.txt": TEXT,
  "/llms-full.txt": TEXT,
} satisfies Record<string, string>;

/** What a preview sends in `X-Robots-Tag`: the Worker, and every asset. */
export const PREVIEW_ROBOTS = "noindex, nofollow";

/** The build's `_headers`: each agent file's type, noindex on a preview. */
export function assetHeaders(indexable: boolean): string {
  const rules = Object.entries(FILE_TYPES).map(
    ([path, type]) => `${path}\n  Content-Type: ${type}\n`
  );
  if (!indexable) {
    rules.push(`/*\n  X-Robots-Tag: ${PREVIEW_ROBOTS}\n`);
  }
  return rules.join("\n");
}
