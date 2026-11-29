import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { imagetools } from "vite-imagetools";
import { readContent } from "./src/content/read-content.ts";
import { englishPath } from "./src/i18n/url-patterns.ts";
import { parseBuildEnv, webAnalyticsToken } from "./src/lib/build-env.ts";

const buildEnv = parseBuildEnv(process.env);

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
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // A bare global, not import.meta.env: vitest turns import.meta.env defines
  // into strings ("false" is truthy), while a global keeps the boolean.
  define: {
    __FEATURE_EN__: JSON.stringify(buildEnv.FEATURE_EN),
    // The public contact block (src/content/contact.ts), never in the repo.
    __CONTACT__: JSON.stringify(buildEnv.PUBLIC_CONTACT),
    __CF_WEB_ANALYTICS_TOKEN__: JSON.stringify(webAnalyticsToken(buildEnv)),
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
    imagetools({
      defaultDirectives: (url) =>
        url.searchParams.has("picture")
          ? new URLSearchParams({ format: "avif;webp", as: "picture" })
          : new URLSearchParams(),
    }),
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart({
      pages: [...spanishPages, ...englishPages].map((path) => ({ path })),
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
    }),
    viteReact(),
  ],
});
