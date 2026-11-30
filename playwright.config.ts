import { defineConfig, devices } from "@playwright/test";

// BASE_URL points the suite at a deployed Worker (a PR preview). Without it,
// Playwright serves the existing build with `vite preview` (the built Worker
// in local workerd): run `pnpm build` first.
const external = process.env.BASE_URL;
const PORT = 4173;
const ci = Boolean(process.env.CI);
const LIGHTBOX = /lightbox\.spec\.ts$/u;
/** Sets its own viewports: the phone project would only repeat it. */
const OWN_VIEWPORTS = /photo-scrim\.spec\.ts$/u;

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
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: LIGHTBOX,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testIgnore: [LIGHTBOX, OWN_VIEWPORTS],
    },
    // The lightbox at the widths brief 09 names, a touch phone among them.
    {
      name: "lightbox-desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
      testMatch: LIGHTBOX,
    },
    {
      name: "lightbox-phone",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
      testMatch: LIGHTBOX,
    },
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
