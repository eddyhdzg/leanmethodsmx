import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { ENGLISH_PATHS, englishPath } from "@/i18n/url-patterns";

// lighthouserc.mjs as LHCI loads it: require() in a fresh Node, with only
// the variables each case sets.
const PRINT = `const { ci } = require("./lighthouserc.mjs").default;
console.log(JSON.stringify({
  urls: ci.collect.url,
  settings: ci.collect.settings,
  server: ci.collect.startServerCommand ?? null,
  outputDir: ci.upload.outputDir,
}));`;

const Collect = z.object({
  urls: z.array(z.string()),
  settings: z.record(z.string(), z.unknown()),
  server: z.string().nullable(),
  outputDir: z.string(),
});

const BASE = "http://localhost:4173";
const SUBPAGE = "/consultoria/planeacion-estrategica";
const PAGES = Object.keys(ENGLISH_PATHS);
const ENGLISH_PAGES = PAGES.flatMap((path) => englishPath(path) ?? []);
const dir = mkdtempSync(join(tmpdir(), "lighthouserc-"));

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A sitemap that lists `paths`, as the build writes it. */
function sitemap(name: string, paths: string[]): string {
  const file = join(dir, name);
  const urls = paths.map(
    (path) => `<url><loc>https://example.com${path}</loc></url>`
  );
  writeFileSync(file, `<urlset>${urls.join("")}</urlset>`);
  return file;
}

function load(env: Record<string, string>) {
  const out = execFileSync(process.execPath, ["-e", PRINT], {
    cwd: process.cwd(),
    env: { PATH: process.env.PATH ?? "", ...env },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return Collect.parse(JSON.parse(out));
}

/** The error lighthouserc.mjs stops LHCI with, or null when it loads. */
function loadError(env: Record<string, string>): string | null {
  try {
    load(env);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe("lighthouserc.mjs", () => {
  it("audits the 10 public templates on the local build, nothing skipped", () => {
    const collect = load({ LHCI_SITEMAP: sitemap("all.xml", PAGES) });
    expect(collect.urls).toHaveLength(10);
    expect(collect.urls).toContain(`${BASE}/`);
    expect(collect.urls).toContain(`${BASE}${SUBPAGE}`);
    expect(collect.settings).toEqual({ chromeFlags: "--no-sandbox" });
    // Gzipped as Cloudflare serves it, not `vite preview` as it is.
    expect(collect.server).toContain("scripts/preview-compressed.ts");
    expect(collect.outputDir).toBe(".lighthouseci");
  });

  it("with English on, audits each template's English slug too", () => {
    const collect = load({
      FEATURE_EN: "true",
      LHCI_SITEMAP: sitemap("both.xml", [...PAGES, ...ENGLISH_PAGES]),
    });
    expect(collect.urls).toHaveLength(20);
    for (const path of [
      "/en",
      "/en/consulting",
      "/en/consulting/strategic-planning",
      "/en/training",
      "/en/training/green-belt",
      "/en/training/schedule",
      "/en/training/choose-a-program",
      "/en/about",
      "/en/contact",
      "/en/privacy",
    ]) {
      expect(collect.urls).toContain(`${BASE}${path}`);
    }
    // A sitemap without English fails the run rather than skip it.
    expect(
      loadError({ FEATURE_EN: "true", LHCI_SITEMAP: sitemap("es.xml", PAGES) })
    ).toContain("the sitemap lists no /en, /en/consulting");
  });

  it("splits the templates across LHCI_SHARD passes, each audited once", () => {
    const both = sitemap("shards.xml", [...PAGES, ...ENGLISH_PAGES]);
    const passes = ["1/4", "2/4", "3/4", "4/4"].map(
      (shard) =>
        load({ FEATURE_EN: "true", LHCI_SITEMAP: both, LHCI_SHARD: shard }).urls
    );
    const all = load({ FEATURE_EN: "true", LHCI_SITEMAP: both }).urls;
    expect(passes.map((urls) => urls.length)).toEqual([5, 5, 5, 5]);
    expect(new Set(passes.flat())).toEqual(new Set(all));
    // Not i/n, or a pass with nothing left to audit: the run fails.
    for (const shard of ["0/4", "5/4", "1/0", "half", "21/30"]) {
      expect(
        loadError({ FEATURE_EN: "true", LHCI_SITEMAP: both, LHCI_SHARD: shard })
      ).toContain(`LHCI_SHARD "${shard}"`);
    }
  });

  it("fails the run when the sitemap lacks a template, or cannot be read", () => {
    const short = sitemap(
      "short.xml",
      PAGES.filter((path) => path !== SUBPAGE)
    );
    expect(loadError({ LHCI_SITEMAP: short })).toContain(
      `the sitemap lists no ${SUBPAGE}`
    );
    expect(loadError({ LHCI_SITEMAP: join(dir, "missing.xml") })).toContain(
      "ENOENT"
    );
  });

  it("audits the 404 and the sign-in page apart, without the two indexing audits", () => {
    const collect = load({ LHCI_NOINDEX: "1" });
    expect(collect.urls).toEqual([
      `${BASE}/no-existe-esta-pagina`,
      `${BASE}/admin/entrar`,
    ]);
    expect(collect.settings).toEqual({
      chromeFlags: "--no-sandbox",
      ignoreStatusCode: true,
      skipAudits: ["is-crawlable", "http-status-code"],
    });
    expect(collect.outputDir).toBe(".lighthouseci/noindex");
  });

  it("audits a deployed preview at its own URL, crawlability aside", () => {
    const preview = "https://leanmethodsmx-pr-7.example.com";
    const collect = load({
      LHCI_BASE_URL: `${preview}/`,
      LHCI_PREVIEW: "1",
      LHCI_SITEMAP: sitemap("preview.xml", PAGES),
    });
    expect(collect.urls[0]).toBe(`${preview}/`);
    expect(collect.urls.every((url) => url.startsWith(preview))).toBe(true);
    expect(collect.settings.skipAudits).toEqual(["is-crawlable"]);
    expect(collect.server).toBeNull();
  });
});
