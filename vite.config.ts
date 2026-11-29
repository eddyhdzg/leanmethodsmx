import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { parseBuildEnv, webAnalyticsToken } from "./src/lib/build-env.ts";

const buildEnv = parseBuildEnv(process.env);

// /admin answers per request (its gate reads the session), so it is never a
// static file. Start discovers every static route on its own, crawled or not.
const ADMIN_PATH = /^\/admin(?:\/|$)/u;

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
    __CF_WEB_ANALYTICS_TOKEN__: JSON.stringify(webAnalyticsToken(buildEnv)),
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
        filter: ({ path }) => !ADMIN_PATH.test(path),
      },
    }),
    viteReact(),
  ],
});
