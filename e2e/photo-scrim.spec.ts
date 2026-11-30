import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

// Dark mode shades a photo only behind its text (`scrim-text`, app.css),
// never the whole photo. Measured as photo-hero.tsx and band.tsx describe:
// the text and its shadow hidden, the lightest 2% of the pixels under each
// line against its white text. AA asks 3:1 of a large line (24 px, or
// 18.66 px bold, and the chevron) and 4.5:1 of the rest. The photo's
// corners stay as the photo is, and from 768 px the sides beside centered
// text mostly so: each patch against the photo bare, without a veil or a
// scrim. On a phone the text fills the column, and the sides beside it
// stay shaded.

const PAGES = [
  "/",
  "/quienes-somos",
  "/entrenamiento",
  "/consultoria",
  "/consultoria/planeacion-estrategica",
  "/entrenamiento/calendario",
  "/entrenamiento/que-programa-elegir",
  "/contacto",
];
/** A phone, then the wider scrim: a tablet, a small laptop, a desktop. */
const WIDTHS = [390, 768, 1024, 1440];
/** From this width the photo's sides beside centered text stay clear. */
const WIDE = 768;
/** A patch, in px: each corner, and each side's strip beside the text. */
const PATCH = 24;
/** The least of a patch's light the scrim may leave: corners, sides. */
const CORNER_KEPT = 0.9;
const SIDE_KEPT = 0.6;
const MEASURED = "data-measured";

interface Box {
  height: number;
  width: number;
  x: number;
  y: number;
}

interface Line {
  box: Box;
  label: string;
  large: boolean;
}

/** sRGB channel to linear light, then relative luminance (WCAG). */
const linear = (channel: number) => {
  const value = channel / 255;
  return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const luminance = (r: number, g: number, b: number) =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

type Pixels = Awaited<ReturnType<typeof decode>>;

/** A screenshot's raw RGB pixels. */
function decode(png: Buffer) {
  return sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
}

/** Each pixel's luminance in a box of a decoded screenshot. */
function luminances({ data, info }: Pixels, box: Box) {
  const values: number[] = [];
  const left = Math.max(0, Math.round(box.x));
  const top = Math.max(0, Math.round(box.y));
  const right = Math.min(info.width, Math.round(box.x + box.width));
  const bottom = Math.min(info.height, Math.round(box.y + box.height));
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const at = (y * info.width + x) * info.channels;
      values.push(
        luminance(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0)
      );
    }
  }
  return values;
}

/** The photo sections (a hero, a photo band), each marked by index. */
function markPhotoSections(page: Page) {
  return page.evaluate((attribute) => {
    const marked: number[] = [];
    for (const [index, section] of [
      ...document.querySelectorAll("main section"),
    ].entries()) {
      if (section.querySelector(":scope > picture > img.absolute")) {
        section.setAttribute(attribute, String(index));
        marked.push(index);
      }
    }
    return marked;
  }, MEASURED);
}

/** Every line of text on a section's photo, and its chevron, by its box. */
function linesOf(page: Page, index: number) {
  return page.evaluate(
    ({ attribute, at }) => {
      const section = document.querySelector(`[${attribute}="${at}"]`);
      const origin = section?.getBoundingClientRect();
      const found: Line[] = [];
      if (!(section && origin)) {
        return found;
      }
      const relative = (rect: DOMRect) => ({
        x: rect.left - origin.left,
        y: rect.top - origin.top,
        width: rect.width,
        height: rect.height,
      });
      for (const element of section.querySelectorAll("h1, h2, h3, p")) {
        const style = getComputedStyle(element);
        const size = Number.parseFloat(style.fontSize);
        const large =
          size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        const range = document.createRange();
        range.selectNodeContents(element);
        for (const rect of range.getClientRects()) {
          if (rect.width > 4 && rect.height > 4) {
            found.push({
              label: `${element.tagName} ${element.textContent?.trim().slice(0, 24)}`,
              large,
              box: relative(rect),
            });
          }
        }
      }
      const chevron = section.querySelector('a[href^="#"] svg');
      if (chevron) {
        found.push({
          label: "chevron",
          large: true,
          box: relative(chevron.getBoundingClientRect()),
        });
      }
      return found;
    },
    { attribute: MEASURED, at: index }
  );
}

/** A screenshot of a section with a stylesheet applied, then taken off. */
async function shotWith(page: Page, index: number, css: string) {
  const style = await page.addStyleTag({ content: css });
  const shot = await page.locator(`[${MEASURED}="${index}"]`).screenshot();
  await style.evaluate((node) => node.parentNode?.removeChild(node));
  return decode(shot);
}

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** A section's lines under AA, and the patches of its photo it darkens. */
async function measure(page: Page, index: number): Promise<string[]> {
  const scope = `[${MEASURED}="${index}"]`;
  const section = page.locator(scope);
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator("img").first()).toHaveJSProperty(
    "complete",
    true
  );
  const lines = await linesOf(page, index);
  const hidden = await shotWith(
    page,
    index,
    `${scope} :is(h1,h2,h3,p,span,a,em,strong){color:transparent!important;text-shadow:none!important}${scope} svg{visibility:hidden!important}`
  );
  const failures = lines.flatMap((line) => {
    const values = luminances(hidden, line.box).sort((a, b) => a - b);
    const lightest = values[Math.floor(values.length * 0.98)] ?? 1;
    const ratio = 1.05 / (lightest + 0.05);
    return ratio < (line.large ? 3 : 4.5)
      ? [`${line.label}: ${ratio.toFixed(2)}:1`]
      : [];
  });
  // The corners, and from 768 px the strips beside the text, with and
  // without everything laid over the photo.
  const shown = await decode(await section.screenshot());
  const bare = await shotWith(
    page,
    index,
    `${scope} > div[aria-hidden="true"]{display:none!important}${scope} [class*="scrim-text"]::before,${scope} [class*="scrim-text"]>*::before{display:none!important}`
  );
  const { width, height } = shown.info;
  const top = Math.min(...lines.map((line) => line.box.y));
  const bottom = Math.max(...lines.map((line) => line.box.y + line.box.height));
  const corners = [
    [0, 0],
    [width - PATCH, 0],
    [0, height - PATCH],
    [width - PATCH, height - PATCH],
  ].map(([x = 0, y = 0]) => ({
    label: `corner ${x},${y}`,
    least: CORNER_KEPT,
    box: { x, y, width: PATCH, height: PATCH },
  }));
  const left = Math.min(...lines.map((line) => line.box.x));
  const right = Math.max(...lines.map((line) => line.box.x + line.box.width));
  // Text set to one side (the home's band) sits at the column's edge.
  const centered = Math.abs(left - (width - right)) < 2;
  const sides = (width >= WIDE && centered ? [0, width - PATCH] : []).map(
    (x) => ({
      label: `side ${x}, ${Math.round(top)} to ${Math.round(bottom)}`,
      least: SIDE_KEPT,
      box: { x, y: top, width: PATCH, height: bottom - top },
    })
  );
  const dimmed = [...corners, ...sides].flatMap(({ box, label, least }) => {
    const kept = mean(luminances(shown, box)) / mean(luminances(bare, box));
    return kept < least ? [`${label}: ${kept.toFixed(2)} of the photo`] : [];
  });
  return [...failures, ...dimmed];
}

for (const width of WIDTHS) {
  for (const path of PAGES) {
    test(`${path} at ${width} px, dark: text on a photo reaches AA, the scrim only behind it`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        deviceScaleFactor: 1,
      });
      await context.addInitScript(() => {
        localStorage.setItem("theme", "dark");
      });
      const page = await context.newPage();
      await page.goto(path, { waitUntil: "load" });
      await page.waitForFunction(
        () =>
          !document.documentElement.classList.contains("accent-font-pending")
      );
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      const sections = await markPhotoSections(page);
      expect(sections.length, path).toBeGreaterThan(0);
      // One section at a time: each takes its own screenshots.
      const failures = await sections.reduce<Promise<string[]>>(
        async (found, index) => [
          ...(await found),
          ...(await measure(page, index)),
        ],
        Promise.resolve([])
      );
      await context.close();
      expect(failures, path).toEqual([]);
    });
  }
}
