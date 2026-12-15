import { expect, test } from "@playwright/test";

// The pull request screenshots (pr-preview.yml's screenshots job): one
// full-page PNG of each page SCREENSHOT_PATHS lists, per width (the
// shot-1280 and shot-390 projects, which playwright.config.ts adds only when
// SCREENSHOT_PATHS is set), into test-results/screenshots/<width>/.

const PATHS = (process.env.SCREENSHOT_PATHS ?? "").split(" ").filter(Boolean);

/** `/entrenamiento/green-belt` as `entrenamiento-green-belt`, `/` as `inicio`. */
function fileName(path: string): string {
  return path === "/" ? "inicio" : path.slice(1).replaceAll("/", "-");
}

for (const path of PATHS) {
  test(`screenshot ${path}`, async ({ page, baseURL }, testInfo) => {
    test.setTimeout(90_000);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    // Never anywhere but the preview this run was given (BASE_URL).
    expect(new URL(page.url()).origin).toBe(new URL(path, baseURL).origin);
    // BelowTheFold skips rendering what is off screen: draw it all.
    await page.addStyleTag({
      content: "* { content-visibility: visible !important; }",
    });
    // Lazy photos and blocks load as they near the viewport: scroll the
    // whole page once, a screen at a time, then back to the top.
    await page.evaluate(async () => {
      const step = (top: number): Promise<void> =>
        top >= document.documentElement.scrollHeight
          ? Promise.resolve()
          : new Promise((resolve) => {
              window.scrollTo(0, top);
              setTimeout(() => resolve(step(top + window.innerHeight)), 150);
            });
      await step(0);
      window.scrollTo(0, 0);
      await document.fonts.ready;
    });
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            [...document.images].every((img) => img.complete)
          ),
        { timeout: 30_000 }
      )
      .toBe(true);
    const width = testInfo.project.name.replace("shot-", "");
    await page.screenshot({
      path: `test-results/screenshots/${width}/${fileName(path)}.png`,
      fullPage: true,
      animations: "disabled",
    });
  });
}
