import { fileURLToPath } from "node:url";
import { compile } from "@inlang/paraglide-js";
import { beforeAll, describe, expect, it } from "vitest";
import { ENGLISH_PATHS, urlPatterns } from "./url-patterns";

// Every build today has English off, so `pnpm i18n` compiles no English URL.
// This compiles the runtime FEATURE_EN=true would ship, under node_modules
// (its polyfill import resolves from there), and asks it the language
// switch's question for every page.
const OUT = fileURLToPath(
  new URL("../../node_modules/.cache/paraglide-english", import.meta.url)
);

interface Runtime {
  deLocalizeUrl: (url: string) => URL;
  extractLocaleFromUrl: (url: string) => string | undefined;
  localizeUrl: (url: string, options: { locale: "es" | "en" }) => URL;
}

function isRuntime(value: unknown): value is Runtime {
  return (
    typeof value === "object" &&
    value !== null &&
    "localizeUrl" in value &&
    "deLocalizeUrl" in value &&
    "extractLocaleFromUrl" in value
  );
}

let runtime: Runtime;
const at = (path: string) => `https://example.com${path}`;

beforeAll(async () => {
  await compile({
    project: "./project.inlang",
    outdir: OUT,
    strategy: ["url", "baseLocale"],
    urlPatterns: urlPatterns(true),
    emitGitIgnore: false,
    emitPrettierIgnore: false,
    emitReadme: false,
  });
  const loaded: unknown = await import(/* @vite-ignore */ `${OUT}/runtime.js`);
  if (!isRuntime(loaded)) {
    throw new Error("the compiled Paraglide runtime has no URL functions");
  }
  runtime = loaded;
}, 30_000);

describe("English URLs (FEATURE_EN=true)", () => {
  const pages = Object.entries(ENGLISH_PATHS).map(([spanish, english]) => [
    spanish,
    english === "/" ? "/en" : `/en${english}`,
  ]);

  it("switches every page to its translated slug and back", () => {
    for (const [spanish = "", english = ""] of pages) {
      expect(runtime.localizeUrl(at(spanish), { locale: "en" }).pathname).toBe(
        english
      );
      expect(runtime.localizeUrl(at(english), { locale: "es" }).pathname).toBe(
        spanish
      );
      expect(runtime.extractLocaleFromUrl(at(english))).toBe("en");
      expect(runtime.deLocalizeUrl(at(english)).pathname).toBe(spanish);
    }
  });

  it("keeps the section anchor", () => {
    const url = runtime.localizeUrl(at("/quienes-somos#mensaje-del-director"), {
      locale: "en",
    });
    expect(`${url.pathname}${url.hash}`).toBe("/en/about#mensaje-del-director");
  });

  it("gives English pages their own search for agents under /en", () => {
    // agentBlock (src/lib/seo/agent.ts) names this endpoint on English pages,
    // and the route answers it from the English index.
    expect(
      runtime.localizeUrl(at("/.well-known/search"), { locale: "en" }).pathname
    ).toBe("/en/.well-known/search");
    expect(runtime.extractLocaleFromUrl(at("/en/.well-known/search"))).toBe(
      "en"
    );
    expect(runtime.deLocalizeUrl(at("/en/.well-known/search")).pathname).toBe(
      "/.well-known/search"
    );
  });

  it("keeps an unknown path in its own language", () => {
    expect(runtime.extractLocaleFromUrl(at("/en/no-existe"))).toBe("en");
    expect(runtime.deLocalizeUrl(at("/en/no-existe")).pathname).toBe(
      "/no-existe"
    );
    expect(runtime.extractLocaleFromUrl(at("/no-existe"))).toBe("es");
  });
});
