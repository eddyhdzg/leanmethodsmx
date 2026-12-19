import { readFileSync } from "node:fs";
import { englishPath } from "./src/i18n/url-patterns.ts";

// LHCI 0.18 loads this file with require(), so it stays synchronous.

// One page per template: home, the consulting hub and its subpage, the
// training hub, a program, the calendar, the program guide, about, contact,
// privacy; with English on, each one's English slug too (`/en`,
// `/en/consulting`...). Each must be in the sitemap, or the run fails
// before it starts.
const SPANISH = [
  "/",
  "/consultoria",
  "/consultoria/planeacion-estrategica",
  "/entrenamiento",
  "/entrenamiento/green-belt",
  "/entrenamiento/calendario",
  "/entrenamiento/que-programa-elegir",
  "/quienes-somos",
  "/contacto",
  "/aviso-de-privacidad",
];
// FEATURE_EN read as the build reads it (src/lib/build-env.ts).
const english = ["1", "true"].includes(process.env.FEATURE_EN ?? "");
const TEMPLATES = english
  ? [...SPANISH, ...SPANISH.flatMap((path) => englishPath(path) ?? [])]
  : SPANISH;

// The two templates no crawler may index, so no sitemap lists them: the 404
// page (status 404) and the /admin sign-in (noindex). LHCI_NOINDEX=1 audits
// them with the same assertions, skipping only the two SEO audits that ask
// for an indexable 200, the opposite of what these pages are for.
const NOINDEX_TEMPLATES = ["/no-existe-esta-pagina", "/admin/entrar"];

const BUILT_SITEMAP =
  ".cloudflare/output/v1/workers/default/assets/sitemap.xml";
const base = (process.env.LHCI_BASE_URL ?? "http://localhost:4173").replace(
  /\/$/u,
  ""
);
const preview = process.env.LHCI_PREVIEW === "1";
const noindex = process.env.LHCI_NOINDEX === "1";

/** Pathnames the sitemap lists. Throws when it cannot be read. */
function sitemapPaths() {
  const xml = readFileSync(process.env.LHCI_SITEMAP || BUILT_SITEMAP, "utf8");
  const locs = [...xml.matchAll(/<loc>\s*(?<loc>[^<\s]+)\s*<\/loc>/gu)];
  return new Set(locs.map((m) => new URL(m.groups?.loc ?? "/").pathname));
}

/**
 * The public templates, all of them: a sitemap that lost one (or could not
 * be read) must fail the run, not shrink it to the pages that are left.
 */
function publicTemplates() {
  const listed = sitemapPaths();
  const missing = TEMPLATES.filter((path) => !listed.has(path));
  if (missing.length > 0) {
    throw new Error(`lighthouserc: the sitemap lists no ${missing.join(", ")}`);
  }
  return TEMPLATES;
}

const SHARD = /^(?<index>[1-9]\d*)\/(?<count>[1-9]\d*)$/u;

/**
 * LHCI_SHARD=i/n audits every n-th of `templates` from the i-th, so n jobs
 * side by side audit each once (ci.yml and pr-preview.yml run four).
 * Unset, all of them. A value that is not i/n, or a pass left with nothing
 * to audit, fails the run.
 */
function shard(templates) {
  const value = process.env.LHCI_SHARD ?? "";
  if (value === "") {
    return templates;
  }
  const groups = SHARD.exec(value)?.groups;
  const index = Number(groups?.index);
  const count = Number(groups?.count);
  const picked = templates.filter(
    (_, position) => position % count === index - 1
  );
  if (!groups || index > count || picked.length === 0) {
    throw new Error(
      `lighthouserc: LHCI_SHARD "${value}" is not i/n with a template to audit`
    );
  }
  return picked;
}

const paths = shard(noindex ? NOINDEX_TEMPLATES : publicTemplates());
const urls = paths.map((path) => `${base}${path}`);

/** Previews send noindex on purpose, so crawlability always fails there. */
function skippedAudits() {
  if (noindex) {
    return ["is-crawlable", "http-status-code"];
  }
  return preview ? ["is-crawlable"] : [];
}
const skipAudits = skippedAudits();

// No base URL means the local build: LHCI starts `vite preview` itself,
// behind gzip as Cloudflare serves it (scripts/preview-compressed.ts).
const server = process.env.LHCI_BASE_URL
  ? {}
  : {
      startServerCommand: "node scripts/preview-compressed.ts --port 4173",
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
        // Lighthouse refuses to audit a 404 document unless told to.
        ...(noindex ? { ignoreStatusCode: true } : {}),
        ...(skipAudits.length > 0 ? { skipAudits } : {}),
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
        // The JS budget is not asserted here: Lighthouse measures what Chrome
        // downloads (zstd or brotli, headers included), while the budget is
        // gzip. scripts/check-seo.ts gates it on every build: it fails a page
        // over JS_GATE (gzip) and logs the 120 KiB target.
      },
    },
    upload: {
      target: "filesystem",
      // Its own folder, so the second pass keeps the first one's reports.
      outputDir: noindex ? ".lighthouseci/noindex" : ".lighthouseci",
    },
  },
};
