import { defineConfig } from "@inlang/paraglide-js";
import { urlPatterns } from "../src/i18n/url-patterns.ts";
import { parseBuildEnv } from "../src/lib/build-env.ts";

// Read by both `pnpm i18n` (the CLI, for tsc and vitest) and the Vite
// plugin, so the two compile the same runtime. Their own flags still win
// (`--strategy`, plugin options); this file adds what a flag cannot carry.
export default defineConfig({
  // English URLs exist only with FEATURE_EN (src/i18n/url-patterns.ts).
  // Workers and current browsers have URLPattern; older ones load it.
  lazyUrlPatternPolyfill: true,
  // `/en/training/` is `/en/training`, never the catch-all.
  trailingSlash: "never",
  urlPatterns: urlPatterns(parseBuildEnv(process.env).FEATURE_EN),
});
