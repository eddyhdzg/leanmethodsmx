import { expect, test } from "@playwright/test";

// The blocks whose code loads after their page's own, on a visit from
// another page of the site (on a full load the prerendered block is already
// there): each takes its skeleton's place, so what follows it never moves.
// The palette's results do in search.spec.ts, an enlarged image in
// lightbox.spec.ts, the dashboard's cards in src/components/admin/loading.test.tsx.

const BLOCKS = [
  {
    block: "the lead form",
    chunk: /\/assets\/lead-form-[\w-]+\.js$/u,
    link: "Contacto",
    loaded: 'form[action="/api/lead"]',
  },
  {
    block: "the program table",
    chunk: /\/assets\/program-matrix-[\w-]+\.js$/u,
    link: "Entrenamiento",
    loaded: "table:not([aria-hidden])",
  },
];

for (const { block, chunk, link, loaded } of BLOCKS) {
  // Where the consent line and the table's caption wrap, and where not.
  for (const width of [390, 1024, 1280]) {
    test(`${block} takes its skeleton's place at ${width} px`, async ({
      page,
    }) => {
      // The form's widget, on a build that has its key: a frame, as
      // Cloudflare's own.
      await page.route("https://challenges.cloudflare.com/**", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `window.turnstile = {
            render(box) {
              box.append(Object.assign(document.createElement("iframe"), { height: 65 }));
              return "e2e";
            },
            reset() {},
            remove() {},
          };`,
        })
      );
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => {
        release = () => resolve();
      });
      await page.route(chunk, async (route) => {
        await held;
        await route.continue();
      });
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/aviso-de-privacidad");
      // Hydrated, so the click below is the router's, not a full load.
      await page.waitForFunction(() => !("$_TSR" in window));
      // Lay out what content-visibility skips below the first screen.
      await page.addStyleTag({
        content: "* { content-visibility: visible !important; }",
      });
      await page
        .getByRole("contentinfo")
        .getByRole("link", { name: link, exact: true })
        .click();
      const main = page.getByRole("main");
      const skeleton = main.locator('[data-slot="skeleton"]');
      await expect(skeleton.first()).toBeVisible();
      // The form's code, and then its widget, wait to come near the screen.
      await skeleton.last().scrollIntoViewIfNeeded();
      const height = await main.evaluate(async (node) => {
        await document.fonts.ready;
        return node.clientHeight;
      });

      release();
      await expect(main.locator(loaded)).toBeVisible();
      await expect(skeleton).toHaveCount(0);
      await expect(main.locator("[data-turnstile]:empty")).toHaveCount(0);
      expect(await main.evaluate((node) => node.clientHeight)).toBe(height);
    });
  }
}

// They come at any time, so one that holds no room moves the table above.
test("/entrenamiento: every photo holds its room before its file comes", async ({
  page,
}) => {
  // Never answered.
  await page.route("**/assets/*.{avif,webp}", () => undefined);
  await page.goto("/entrenamiento", { waitUntil: "domcontentloaded" });
  const photos = page.getByRole("main").locator("picture > img");
  await expect(photos).not.toHaveCount(0);
  const flat = await photos.evaluateAll((all) =>
    all.flatMap((img) => (img.clientHeight > 0 ? [] : [img.outerHTML]))
  );
  expect(flat).toEqual([]);
});
