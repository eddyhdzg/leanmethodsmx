import { defineConfig } from "drizzle-kit";

// Generate only: `pnpm db:generate` writes SQL into migrations/. Applying it
// is the release's job (cf d1 migrations apply), never drizzle-kit's.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/schema.ts",
  out: "./migrations",
});
