import { defineConfig, devices } from "@playwright/test";

// BASE_URL points the suite at a deployed Worker (a PR preview). Without it,
// Playwright serves the existing build with `vite preview` (the built Worker
// in local workerd): run `pnpm build` first.
const external = process.env.BASE_URL;
const PORT = 4173;
const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: external
    ? undefined
    : {
        command: `pnpm preview --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !ci,
        timeout: 120_000,
      },
});
