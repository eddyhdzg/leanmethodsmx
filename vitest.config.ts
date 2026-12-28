import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { parseBuildEnv, siteFor } from "./src/lib/build-env.ts";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

// A page imports its photos through vite-imagetools (`?w=...&picture`, a
// lightbox's `&lightbox`, or a single file), which only the build runs. In the unit
// project each resolves to a stand-in, so a test renders a whole page as the
// prerender does without encoding a photo.
const IMAGE_IMPORT = /\.(?:jpe?g|png)\?/u;
const PICTURE_QUERY = /[?&]picture(?:&|$)/u;
const LIGHTBOX_QUERY = /[?&]lightbox(?:&|$)/u;
const STUB_PICTURE = {
  sources: { avif: "/assets/foto.avif 390w", webp: "/assets/foto.webp 390w" },
  img: { src: "/assets/foto.webp", w: 390, h: 260 },
};
const STUB_FULL = {
  src: "/assets/foto-completa.webp",
  width: 960,
  height: 720,
};
const imageStub: Plugin = {
  name: "image-stub",
  enforce: "pre",
  resolveId: (id) => (IMAGE_IMPORT.test(id) ? `\0image-stub:${id}` : null),
  load(id) {
    if (!id.startsWith("\0image-stub:")) {
      return null;
    }
    const stubs = [
      { query: PICTURE_QUERY, value: STUB_PICTURE },
      { query: LIGHTBOX_QUERY, value: STUB_FULL },
    ];
    const value =
      stubs.find(({ query }) => query.test(id))?.value ?? "/assets/foto.webp";
    return `export default ${JSON.stringify(value)};`;
  },
};
// Every build today has English off (vite.config.ts defines the same global).
// No contact block: tests pass their own example contact. A production site.
const define = {
  __FEATURE_EN__: "false",
  __CONTACT__: "null",
  __SITE__: JSON.stringify(siteFor(parseBuildEnv({}))),
};

// The migrations the release applies to production, applied here to a local
// D1 (test/apply-migrations.ts), so a test exercises the DDL that ships.
const migrations = await readD1Migrations(
  fileURLToPath(new URL("./migrations", import.meta.url))
);

export default defineConfig({
  test: {
    projects: [
      {
        // Worker code, inside workerd, with the bindings cloudflare.config.ts
        // declares.
        resolve: { alias },
        define,
        plugins: [
          cloudflareTest({
            config: "./cloudflare.config.ts",
            // Bindings from the deploy config; the entry is a stub
            // (test/worker.ts) because Start's needs its build plugins.
            main: "./test/worker.ts",
            // Never the real database: tests write rows.
            remoteBindings: false,
            miniflare: {
              bindings: { TEST_MIGRATIONS: migrations },
              // Behind a flag in cloudflare.config.ts; always on, and local,
              // here.
              kvNamespaces: ["ADMIN_CACHE"],
            },
          }),
        ],
        test: {
          name: "worker",
          include: ["src/server/**/*.test.{ts,tsx}"],
          setupFiles: ["./test/apply-migrations.ts"],
          // vitest 5 ships each file's cached module graph to workerd in one
          // WebSocket message, which dies past 32 MiB
          // (cloudflare/workers-sdk#16349). Off before the suite grows.
          fsModuleCache: false,
        },
      },
      {
        // Pure code in Node. scripts/tz-test.sh runs this project under three
        // time zones.
        resolve: { alias },
        define,
        plugins: [imageStub],
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/server/**"],
          environment: "node",
          // Every run reads the code fresh (sop.sh asserts uncached counts).
          fsModuleCache: false,
        },
      },
    ],
  },
});
