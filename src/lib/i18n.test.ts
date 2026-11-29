import { describe, expect, it } from "vitest";
import {
  deLocalizeUrl,
  extractLocaleFromUrl,
  localizeHref,
} from "@/paraglide/runtime.js";

const SLASH_END = /\/$/u;

// `pnpm test` compiles Paraglide with FEATURE_EN unset, as every build today
// (project.inlang/paraglide.config.ts), so the runtime has no English URL.
describe("English while FEATURE_EN is off", () => {
  it("reads every /en path, the API included, as a Spanish path", () => {
    for (const path of ["/en", "/en/", "/en/training", "/en/api/health"]) {
      const url = new URL(path, "https://example.com");
      expect(extractLocaleFromUrl(url)).toBe("es");
      // No route matches it, so server and browser show the Spanish 404.
      // (Paraglide drops a trailing slash: `trailingSlash: "never"`.)
      expect(deLocalizeUrl(url).pathname).toBe(path.replace(SLASH_END, ""));
    }
  });

  it("leaves Spanish paths alone and links home to the Spanish home", () => {
    for (const path of ["/", "/entrenamiento", "/api/health", "/enlaces"]) {
      expect(localizeHref(path)).toBe(path);
    }
  });
});
