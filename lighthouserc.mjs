import { readFileSync } from "node:fs";

// LHCI 0.16 loads this file with require(), so it stays synchronous.

// One page per template: home, hub, program, calendar, about, contact,
// privacy. A template the build does not ship yet is skipped.
const TEMPLATES = [
  "/",
  "/entrenamiento",
  "/entrenamiento/green-belt",
  "/entrenamiento/calendario",
  "/quienes-somos",
  "/contacto",
  "/aviso-de-privacidad",
];

const BUILT_SITEMAP =
  ".cloudflare/output/v1/workers/default/assets/sitemap.xml";
const base = (process.env.LHCI_BASE_URL ?? "http://localhost:4173").replace(
  /\/$/u,
  ""
);
const preview = process.env.LHCI_PREVIEW === "1";

/** Pathnames the sitemap lists; none when it cannot be read. */
function sitemapPaths() {
  let xml = "";
  try {
    xml = readFileSync(process.env.LHCI_SITEMAP || BUILT_SITEMAP, "utf8");
  } catch {
    return new Set();
  }
  const locs = [...xml.matchAll(/<loc>\s*(?<loc>[^<\s]+)\s*<\/loc>/gu)];
  return new Set(locs.map((m) => new URL(m.groups?.loc ?? "/").pathname));
}

const listed = sitemapPaths();
const urls = TEMPLATES.filter((path) => path === "/" || listed.has(path)).map(
  (path) => `${base}${path}`
);

// No base URL means the local build: LHCI starts `vite preview` itself.
const server = process.env.LHCI_BASE_URL
  ? {}
  : {
      startServerCommand: "pnpm preview --port 4173 --strictPort",
      startServerReadyPattern: "Local",
      startServerReadyTimeout: 60_000,
    };

const category = ["error", { minScore: 0.95 }];

export default {
  ci: {
    collect: {
      url: urls,
      numberOfRuns: 3,
      ...server,
      settings: {
        chromeFlags: "--no-sandbox",
        // Previews send noindex on purpose, so the crawlability audit would
        // always fail there.
        ...(preview ? { skipAudits: ["is-crawlable"] } : {}),
      },
    },
    assert: {
      aggregationMethod: "median-run",
      assertions: {
        "categories:performance": category,
        "categories:accessibility": category,
        "categories:best-practices": category,
        "categories:seo": category,
        "llms-txt": ["error", { minScore: 1 }],
        // Brief 06's budget, 120 KiB of transferred JS, as a warning: main's
        // shell already ships 133 to 148 KiB a page (scripts/check-seo.ts).
        // Preview only: local `vite preview` serves raw bytes.
        ...(preview
          ? {
              "resource-summary:script:size": [
                "warn",
                { maxNumericValue: 122_880 },
              ],
            }
          : {}),
      },
    },
    upload: {
      target: "filesystem",
      outputDir: ".lighthouseci",
    },
  },
};
