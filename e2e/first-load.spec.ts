import type { Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import sharp from "sharp";
import { readContent } from "../src/content/read-content";

// What a page sends before its hero photo paints. Mobile Lighthouse
// simulates the load over a slow 4G link and charges the LCP for every
// request that finished before the photo painted in the real run, so the
// accent font waits for the hero (src/lib/accent-font.ts), the logo's
// paths travel once, the hydration data carries no Markdown and only the
// lists a page draws, and a phone takes a diagram file its width needs.

/** The public templates whose LCP is a photo hero (lighthouserc.mjs). */
const PHOTO_HERO_PAGES = [
  "/",
  "/consultoria",
  "/consultoria/planeacion-estrategica",
  "/entrenamiento",
  "/entrenamiento/green-belt",
  "/entrenamiento/calendario",
  "/entrenamiento/que-programa-elegir",
  "/quienes-somos",
  "/contacto",
];
/** Pages whose hero sets a tagline in the accent italic. */
const TAGLINE_PAGES = ["/", "/consultoria", "/entrenamiento", "/contacto"];
const ACCENT_FONT = /\/assets\/newsreader-[\w-]+\.woff2$/u;
const PENDING = "accent-font-pending";
const PHONE = { width: 390, height: 844 };
const LOGO = "Lean Methods México";
const CHOOSE = "/entrenamiento/que-programa-elegir";
const DIAGRAM =
  "Certificación Internacional Lean Seis Sigma: niveles Champion, Yellow Belt, Green Belt, Upgrade y Black Belt";
const WIDTH = /\s(?<width>\d+w)$/u;
/** A computed font-family that starts with the accent font itself. */
const ACCENT_FIRST = /^"?Newsreader"?,/u;
/** The mark's four brand colors (app.css), the same in both themes. */
const BRAND_COLORS: Record<string, readonly number[]> = {
  navy: [17, 100, 152],
  blue: [65, 131, 173],
  steel: [112, 162, 193],
  pale: [160, 193, 214],
};
/** A screenshot pixel this close to a brand color, per channel, is on it. */
const COLOR_SLACK = 6;
/** A program's one-line summary: the certification cards print it. */
const SUMMARY = readContent().programs[0]?.summary ?? "";

/** Waits for the accent font's class to go and for every font to settle. */
async function accentFontLoaded(page: Page) {
  await page.waitForFunction(
    (pending) => !document.documentElement.classList.contains(pending),
    PENDING
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

/**
 * When the page loaded and painted its LCP, and when the accent font's
 * request started and finished (Lighthouse counts a request that finished
 * before the LCP painted).
 */
function timings(page: Page) {
  return page.evaluate(
    (pattern) =>
      new Promise<{
        font: { end: number; start: number } | null;
        lcp: number;
        load: number;
      }>((resolve) => {
        new PerformanceObserver((list) => {
          const [navigation] = performance.getEntriesByType("navigation");
          const font = performance
            .getEntriesByType("resource")
            .find((entry) => new RegExp(pattern, "u").test(entry.name));
          resolve({
            font:
              font instanceof PerformanceResourceTiming
                ? { start: font.startTime, end: font.responseEnd }
                : null,
            lcp: list.getEntries().at(-1)?.startTime ?? 0,
            load:
              navigation instanceof PerformanceNavigationTiming
                ? navigation.loadEventStart
                : 0,
          });
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
    ACCENT_FONT.source
  );
}

/** The brand colors a screenshot shows fewer than four pixels of. */
async function missingBrandColors(png: Buffer) {
  const { data, info } = await sharp(png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const onColor = (start: number, rgb: readonly number[]) =>
    rgb.every(
      (value, channel) =>
        Math.abs((data[start + channel] ?? 0) - value) <= COLOR_SLACK
    );
  const starts = Array.from(
    { length: data.length / info.channels },
    (_, pixel) => pixel * info.channels
  );
  return Object.entries(BRAND_COLORS)
    .filter(([, rgb]) => starts.filter((i) => onColor(i, rgb)).length < 4)
    .map(([name]) => name);
}

/** Every layout shift so far that no input caused, summed. */
function layoutShift(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        new PerformanceObserver((list) => {
          // LayoutShift is not in TypeScript's DOM types: read its fields.
          const shifts = list.getEntries().map((entry) => ({
            value:
              "value" in entry && typeof entry.value === "number"
                ? entry.value
                : 0,
            input: "hadRecentInput" in entry && entry.hadRecentInput === true,
          }));
          resolve(
            shifts
              .filter((shift) => !shift.input)
              .reduce((sum, shift) => sum + shift.value, 0)
          );
        }).observe({ type: "layout-shift", buffered: true });
        // No shift at all: no entry ever arrives.
        setTimeout(() => resolve(0), 500);
      })
  );
}

for (const path of PHOTO_HERO_PAGES) {
  test(`${path}: the accent italic is not preloaded and waits until the hero has painted`, async ({
    page,
  }) => {
    await page.goto(path, { waitUntil: "load" });
    await expect(
      page.locator('link[rel="preload"][href*="newsreader"]')
    ).toHaveCount(0);
    await accentFontLoaded(page);
    const { font, lcp, load } = await timings(page);
    // A page that sets no accent italic in reach never asks for it. When it
    // does, the request starts after `load` and is still running when the
    // hero paints, so Lighthouse's LCP never counts it.
    expect({
      startsAfterLoad: (font?.start ?? load) >= load,
      endsAfterHero: (font?.end ?? Number.POSITIVE_INFINITY) > lcp,
    }).toEqual({ startsAfterLoad: true, endsAfterHero: true });
  });
}

for (const path of TAGLINE_PAGES) {
  test(`${path} at 390 px: the hero's tagline swaps to the accent italic, shifting nothing`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: PHONE,
      deviceScaleFactor: 3,
      isMobile: true,
    });
    const page = await context.newPage();
    const font = page.waitForResponse(ACCENT_FONT);
    await page.goto(path);
    await font;
    await accentFontLoaded(page);
    const tagline = page.locator("main section p.font-display").first();
    await expect(tagline).toBeVisible();
    expect(
      await tagline.evaluate((node) => getComputedStyle(node).fontFamily)
    ).toMatch(ACCENT_FIRST);
    expect(
      await page.evaluate(() =>
        document.fonts.check("italic 400 24px Newsreader")
      )
    ).toBe(true);
    expect(await layoutShift(page)).toBeLessThan(0.01);
    await context.close();
  });
}

test.describe("with JavaScript off", () => {
  it.use({ javaScriptEnabled: false });

  it("the accent italic loads with the page, as any other font", async ({
    page,
  }) => {
    const font = page.waitForResponse(ACCENT_FONT);
    await page.goto("/entrenamiento");
    expect((await font).ok()).toBe(true);
  });
});

test("the footer draws the header's logo paths with <use>: one copy per page", async ({
  page,
}) => {
  await page.goto("/");
  const footerLogo = page.getByRole("contentinfo").getByRole("img", {
    name: LOGO,
  });
  await expect(footerLogo).toBeVisible();
  await expect(page.locator("#logo-artwork")).toHaveCount(1);
  await expect(page.getByRole("banner").locator("#logo-artwork")).toHaveCount(
    1
  );
  await expect(footerLogo.locator('use[href="#logo-artwork"]')).toHaveCount(1);
  await expect(footerLogo.locator("path")).toHaveCount(0);
  // Drawn in the mark's four colors, which the <use> copy resolves from the
  // header's classes, in both themes (an unstyled copy draws them black).
  await footerLogo.scrollIntoViewIfNeeded();
  expect(
    await missingBrandColors(await footerLogo.screenshot()),
    "light"
  ).toEqual([]);
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  expect(
    await missingBrandColors(await footerLogo.screenshot()),
    "dark"
  ).toEqual([]);
});

test("a prerendered page hydrates from its blocks, not its Markdown source", async ({
  request,
}) => {
  const html = await (await request.get(CHOOSE)).text();
  expect(html).toContain("blocks:");
  expect(html).not.toContain(",body:");
  // A Markdown link, as content/es/que-programa-elegir.md writes it.
  expect(html).not.toContain("](/entrenamiento/champion)");
});

test("a page's hydration data holds only the lists it draws", async ({
  request,
}) => {
  const [about, choose] = await Promise.all(
    ["/quienes-somos", CHOOSE].map(async (path) =>
      (await request.get(path)).text()
    )
  );
  expect(SUMMARY).not.toBe("");
  // Its certification cards print the programs; /quienes-somos has none.
  expect(choose).toContain(SUMMARY);
  expect(about).not.toContain(SUMMARY);
  expect(about).toContain("matrix:null");
});

test(`${CHOOSE}: the levels diagram comes at 480, 720 and 960 px`, async ({
  page,
}) => {
  await page.goto(CHOOSE);
  const sources = page
    .locator(`picture:has(img[alt="${DIAGRAM}"]) source`)
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        type: node.getAttribute("type"),
        sizes: node.getAttribute("sizes"),
        srcset: node.getAttribute("srcset") ?? "",
      }))
    );
  expect(
    (await sources).map(({ type, sizes, srcset }) => ({
      type,
      sizes,
      widths: srcset
        .split(",")
        .map((candidate) => WIDTH.exec(candidate.trim())?.groups?.width),
    }))
  ).toEqual(
    ["image/avif", "image/webp"].map((type) => ({
      type,
      sizes: "(min-width: 704px) 640px, calc(100vw - 32px)",
      widths: ["480w", "720w", "960w"],
    }))
  );
});

// Lighthouse's phone (412 px at 1.75x) and a 390 px phone at 2x both need
// under 720 device pixels across the diagram.
for (const phone of [
  { width: 412, height: 823, scale: 1.75 },
  { width: 390, height: 844, scale: 2 },
]) {
  test(`${CHOOSE} at ${phone.width} px and ${phone.scale}x takes the 720 px diagram, never the 960`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: phone.width, height: phone.height },
      deviceScaleFactor: phone.scale,
      isMobile: true,
    });
    const page = await context.newPage();
    const fetched: string[] = [];
    page.on("request", (request) => fetched.push(request.url()));
    await page.goto(CHOOSE);
    // Inside its zoom button, whose children are presentational: by alt.
    const diagram = page.locator(`img[alt="${DIAGRAM}"]`);
    await diagram.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        diagram.evaluate(
          (img) =>
            img instanceof HTMLImageElement &&
            img.complete &&
            img.naturalWidth > 0
        )
      )
      .toBe(true);
    const avif = (
      (await page
        .locator(`picture:has(img[alt="${DIAGRAM}"]) source[type="image/avif"]`)
        .getAttribute("srcset")) ?? ""
    )
      .split(",")
      .map((candidate) => candidate.trim().split(" "));
    const file = (width: string) =>
      avif.find(([, w]) => w === width)?.[0] ?? `missing ${width}`;
    expect(
      new URL(
        await diagram.evaluate((img) =>
          img instanceof HTMLImageElement ? img.currentSrc : ""
        )
      ).pathname
    ).toBe(file("720w"));
    expect(fetched.map((url) => new URL(url).pathname)).not.toContain(
      file("960w")
    );
    await context.close();
  });
}
