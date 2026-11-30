import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { imagetools } from "vite-imagetools";
import { searchIndex } from "./scripts/build-search-index.ts";
import { ogImages } from "./scripts/og-images.ts";
import { readContent } from "./src/content/read-content.ts";
import { englishPath } from "./src/i18n/url-patterns.ts";
import {
  parseBuildEnv,
  siteFor,
  turnstileSiteKey,
  webAnalyticsToken,
} from "./src/lib/build-env.ts";
import { FILE_TYPES } from "./src/lib/seo/asset-headers.ts";

const buildEnv = parseBuildEnv(process.env);
const site = siteFor(buildEnv);

// Invalid content stops every build, dev server and preview here, with the
// file and field of each problem (src/content/load.ts).
const content = readContent();
// Exactly the public pages: Spanish always, English with FEATURE_EN. Never
// /admin (it answers per request: its gate reads the session), /api or a
// crawled variant of a page.
const spanishPages = content.sources.pages.map((page) => page.path);
const englishPages = buildEnv.FEATURE_EN
  ? spanishPages.flatMap((path) => englishPath(path) ?? [])
  : [];

// TanStack Start on Cloudflare Workers. Plugin order matters: Paraglide
// compiles the catalog, then Tailwind, cloudflare() wraps the SSR environment,
// then Start, then React.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // cmdk bundles Radix's Dialog for a Command.Dialog the palette never
      // renders (it sits in Base UI's): a stub keeps Radix out of the chunk.
      "@radix-ui/react-dialog": fileURLToPath(
        new URL("./src/lib/radix-dialog-stub.ts", import.meta.url)
      ),
    },
  },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            // What a page loads before it hydrates, in one chunk. Without the
            // group, Rolldown files every module the entry and a lazy chunk
            // share on its own (each route's definition, the shell's
            // pieces), and every page preloaded about 30 of them.
            // Then the page pieces eight or more chunks share (the photo
            // hero, the Markdown, the sections), in one more: each was a
            // file of its own, under 1.3 KiB, and Lighthouse's slow 4G
            // gives each file a round trip on one of six connections. Every
            // page loads all of it, so the shortest ones carry pieces they
            // do not draw (the date format and cohort labels, Markdown on
            // the home): 1.5 to 2.6 KiB more there, for five or six fewer
            // files on the training pages. A lower count also takes
            // the program pages' pieces, which every other page would then
            // load (JS_GATE).
            codeSplitting: {
              groups: [
                { name: "app", tags: ["$initial"] },
                { name: "page", test: /[\\/]src[\\/]/u, minShareCount: 8 },
              ],
            },
          },
        },
      },
    },
  },
  // A bare global, not import.meta.env: vitest turns import.meta.env defines
  // into strings ("false" is truthy), while a global keeps the boolean.
  define: {
    __FEATURE_EN__: JSON.stringify(buildEnv.FEATURE_EN),
    // The public contact block (src/content/contact.ts), never in the repo.
    __CONTACT__: JSON.stringify(buildEnv.PUBLIC_CONTACT),
    __CF_WEB_ANALYTICS_TOKEN__: JSON.stringify(webAnalyticsToken(buildEnv)),
    // This build's origin, and whether it may be indexed (siteFor).
    __SITE__: JSON.stringify(site),
    // Previews always show Turnstile's test key (turnstileSiteKey).
    "import.meta.env.VITE_TURNSTILE_SITE_KEY": JSON.stringify(
      turnstileSiteKey(buildEnv) ?? ""
    ),
  },
  plugins: [
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      // Same options as `pnpm i18n` (package.json): both write the same
      // physical files to src/paraglide, so tsc and vitest can read whichever
      // ran last. Locale from the URL only: no cookie, no header. Both also
      // read project.inlang/paraglide.config.ts (the localized URLs).
      strategy: ["url", "baseLocale"],
      outputStructure: "message-modules",
      emitTsDeclarations: true,
    }),
    tailwindcss(),
    // `import photo from "./photo.jpg?w=640;1280&picture"`: AVIF and WebP at
    // build time, for <ResponsiveImage> (src/components/layout).
    // `import full from "./diagram.png?w=960&lightbox"`: one WebP, fine
    // enough for small text, and its size, for a lightbox (ZoomableImage).
    imagetools({
      defaultDirectives: (url) => {
        if (url.searchParams.has("picture")) {
          return new URLSearchParams({ format: "avif;webp", as: "picture" });
        }
        if (url.searchParams.has("lightbox")) {
          return new URLSearchParams({
            format: "webp",
            quality: "90",
            as: "metadata:src;width;height",
          });
        }
        return new URLSearchParams();
      },
    }),
    // /search/<locale>.json for the palette and `virtual:search-index` for
    // /.well-known/search; before cloudflare(), so `vite dev` serves the
    // JSON ahead of the Worker.
    searchIndex({ english: buildEnv.FEATURE_EN }),
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({
      // The pages, then the agent files, written as static files
      // (src/lib/seo/agent-files.ts answers them; asset-headers.ts lists
      // them and their types). `.md` twins stay in the Worker.
      pages: [...spanishPages, ...englishPages, ...Object.keys(FILE_TYPES)].map(
        (path) => ({ path })
      ),
      // `/entrenamiento.html`, not `/entrenamiento/index.html`: the asset
      // router then serves `/entrenamiento` directly and 307s the slashed
      // form to it, matching the router's canonical (no trailing slash).
      // The default layout 307s every page to `/entrenamiento/` instead.
      prerender: {
        enabled: true,
        autoStaticPathsDiscovery: false,
        crawlLinks: false,
        autoSubfolderIndex: false,
      },
      // Ours lists hreflang alternates and lastmod from the content.
      sitemap: { enabled: false },
    }),
    viteReact(),
    // After the prerender: a 1200x630 card per page, and `_headers` (the
    // agent files' UTF-8 types; noindex on previews).
    ogImages(site),
  ],
});
