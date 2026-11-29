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
import {
  parseBuildEnv,
  siteFor,
  turnstileSiteKey,
  webAnalyticsToken,
} from "./src/lib/build-env.ts";

const buildEnv = parseBuildEnv(process.env);
const site = siteFor(buildEnv);
const HOME_PATH = /^\/(?:[a-z]{2}\/)?$/u;

// /admin answers per request (its gate reads the session), so it is never a
// static file. Start discovers every static route on its own, crawled or not.
const ADMIN_PATH = /^\/admin(?:\/|$)/u;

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
      // ran last. Locale from the URL only: no cookie, no header.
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
    // /search/<locale>.json for the palette and `virtual:search-index` for
    // /.well-known/search; before cloudflare(), so `vite dev` serves the
    // JSON ahead of the Worker.
    searchIndex({ english: buildEnv.FEATURE_EN }),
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
        // /admin is never static. An index route (`consultoria/index.tsx`) is
        // discovered as `/consultoria/` and would also write
        // consultoria/index.html, a twin the asset router serves at the
        // slashed URL. Its links have no slash and are crawled, so keep
        // only the homes (`/`, `/en/`) among slashed paths.
        filter: ({ path }) =>
          !ADMIN_PATH.test(path) &&
          (HOME_PATH.test(path) || !path.endsWith("/")),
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
