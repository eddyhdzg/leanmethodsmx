import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { ogImages } from "./scripts/og-images.ts";
import { parseBuildEnv, siteFor } from "./src/lib/build-env.ts";

const buildEnv = parseBuildEnv(process.env);
const site = siteFor(buildEnv);

// TanStack Start on Cloudflare Workers. Plugin order matters: Paraglide
// compiles the catalog, then Tailwind, cloudflare() wraps the SSR environment,
// then Start, then React.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // A bare global, not import.meta.env: vitest turns import.meta.env defines
  // into strings ("false" is truthy), while a global keeps the boolean.
  define: {
    __FEATURE_EN__: JSON.stringify(buildEnv.FEATURE_EN),
    // Origin, indexing and public contact of this build (siteFor).
    __SITE__: JSON.stringify(site),
  },
  plugins: [
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      // Same options as `pnpm i18n` (package.json): both write the same
      // physical files to src/paraglide, so tsc and vitest can read whichever
      // ran last. Locale from the URL only: no cookie, no header.
      strategy: ["url", "baseLocale"],
      outputStructure: "message-modules",
      emitTsDeclarations: true,
    }),
    tailwindcss(),
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({
      // `/entrenamiento.html`, not `/entrenamiento/index.html`: the asset
      // router then serves `/entrenamiento` directly and 307s the slashed
      // form to it, matching the router's canonical (no trailing slash).
      // The default layout 307s every page to `/entrenamiento/` instead.
      prerender: {
        enabled: true,
        crawlLinks: true,
        autoSubfolderIndex: false,
      },
      // The agent files, written as static files (src/lib/seo/agent-files.ts
      // answers them). The crawl from "/" finds the pages. `.md` twins stay
      // in the Worker: no link reaches them for the crawler to follow.
      pages: [
        "/",
        "/robots.txt",
        "/sitemap.xml",
        "/llms.txt",
        "/llms-full.txt",
      ].map((path) => ({ path })),
      // Ours lists hreflang alternates and lastmod from the content.
      sitemap: { enabled: false },
    }),
    viteReact(),
    // After the prerender: a 1200x630 card per page, `_headers` on previews.
    ogImages(site),
  ],
});
