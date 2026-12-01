import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import sharp from "sharp";

// Dark mode shades a photo only behind its text (`scrim-text`, app.css),
// never the whole photo. Measured as photo-hero.tsx describes: the text
// and its shadow hidden, the lightest 2% of the pixels under each line
// against its white text. AA asks 3:1 of a large line (24 px, or 18.66 px
// bold, and the chevron) and 4.5:1 of the rest. Against the bare photo,
// with the layers over it hidden, the photo's corners keep their light,
// and from 768 px the strips on both sides of the text keep most of
// theirs, wherever the text sits: centered, or at the column's start
// (`scrim-start`). Below 768 px the text fills more of the column, and the
// sides beside it stay shaded. The bare photo itself is lifted, never
// dimmed: as light as its file, or lighter.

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
/**
 * A phone, and an iPad mini, the phone's scrim near its widest (a
 * landscape photo shows nearly whole); then the wider scrim: a tablet, a
 * small laptop, a desktop.
 */
const WIDTHS = [390, 744, 768, 1024, 1440];
/** From this width the strips beside the text keep most of their light. */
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
  /** The ratios assume white text: the line's, its links' included. */
  white: boolean;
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

/**
 * The photo sections with text on the photo (a hero, a photo band), each
 * marked by index. A photo band with no text needs no scrim.
 */
function markPhotoSections(page: Page) {
  return page.evaluate((attribute) => {
    /** Text a reader sees: screen-reader-only text lays out, unseen. */
    const shows = (root: Element) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim() ?? "";
        if (text !== "" && !node.parentElement?.closest(".sr-only")) {
          return true;
        }
      }
      return false;
    };
    const marked: number[] = [];
    for (const [index, section] of [
      ...document.querySelectorAll("main section"),
    ].entries()) {
      const photo = section.querySelector(":scope > picture > img.absolute");
      if (photo && shows(section)) {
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
      const isWhite = (node: Element) =>
        getComputedStyle(node).color === "rgb(255, 255, 255)";
      /** The boxes of an element's text a reader sees, line by line. */
      const shown = (element: Element) => {
        const rects: DOMRect[] = [];
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent?.trim() ?? "";
          // Screen-reader-only text lays out a line nobody sees.
          if (text !== "" && !node.parentElement?.closest(".sr-only")) {
            const range = document.createRange();
            range.selectNodeContents(node);
            rects.push(...range.getClientRects());
          }
        }
        return rects.filter((rect) => rect.width > 4 && rect.height > 4);
      };
      for (const element of section.querySelectorAll("h1, h2, h3, h4, p, li")) {
        const style = getComputedStyle(element);
        const size = Number.parseFloat(style.fontSize);
        const large =
          size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        // Screen-reader-only text is not measured, so its color is not asked.
        const white = [element, ...element.querySelectorAll("*")]
          .filter((node) => !node.closest(".sr-only"))
          .every(isWhite);
        for (const rect of shown(element)) {
          found.push({
            label: `${element.tagName} ${element.textContent?.trim().slice(0, 24)}`,
            large,
            white,
            box: relative(rect),
          });
        }
      }
      // The bare chevron, named by its aria-label: a pill's (Quiénes somos's
      // "Conoce más sobre nosotros") sits on the pill's own fill, not the
      // photo, and is the pill's text color.
      const chevron = section.querySelector('a[aria-label][href^="#"] svg');
      if (chevron) {
        found.push({
          label: "chevron",
          large: true,
          white: isWhite(chevron),
          box: relative(chevron.getBoundingClientRect()),
        });
      }
      return found;
    },
    { attribute: MEASURED, at: index }
  );
}

/**
 * A screenshot of a section with a stylesheet applied, then taken off.
 * Transitions finish first: none caught mid-fade.
 */
async function shotWith(page: Page, index: number, css: string) {
  const style = await page.addStyleTag({ content: css });
  const shot = await page
    .locator(`[${MEASURED}="${index}"]`)
    .screenshot({ animations: "disabled" });
  await style.evaluate((node) => node.parentNode?.removeChild(node));
  return decode(shot);
}

const mean = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** A section's lines under AA, and the patches of its photo it darkens. */
async function measure(
  page: Page,
  index: number,
  viewport: number
): Promise<string[]> {
  const scope = `[${MEASURED}="${index}"]`;
  const section = page.locator(scope);
  await section.scrollIntoViewIfNeeded();
  // Loaded is not painted: a band's photo is lazy and decodes async.
  const photo = section.locator(":scope > picture > img");
  await expect(photo).toHaveJSProperty("complete", true);
  await photo.evaluate(async (img) => {
    if (img instanceof HTMLImageElement) {
      await img.decode();
    }
  });
  const lines = await linesOf(page, index);
  // With no lines there would be nothing to measure, and nothing to fail.
  expect(lines.length, scope).toBeGreaterThan(0);
  // The photo with all that lies over it but the text: veil, scrim.
  const hidden = await shotWith(
    page,
    index,
    `${scope} *{color:transparent!important;text-shadow:none!important}${scope} svg{visibility:hidden!important}`
  );
  const failures = lines.flatMap((line) => {
    const values = luminances(hidden, line.box).sort((a, b) => a - b);
    const lightest = values[Math.floor(values.length * 0.98)];
    const ratio =
      lightest === undefined ? Number.NaN : 1.05 / (lightest + 0.05);
    return [
      ...(line.white ? [] : [`${line.label}: not white, measured as white`]),
      // NaN (no pixels under the line) fails too.
      ...(ratio >= (line.large ? 3 : 4.5)
        ? []
        : [`${line.label}: ${ratio.toFixed(2)}:1`]),
    ];
  });
  // The corners, and from 768 px the strips on both sides of the text,
  // against the photo bare: the section's children but the picture, and
  // the section's and the picture's ::before and ::after, hidden; the photo
  // as the page lifts it (its filter). A mask or a blend mode on the photo
  // would get past this; nothing here uses one.
  const overlaysOff = `${scope} > :not(picture),${scope}::before,${scope}::after,${scope} > picture::before,${scope} > picture::after{visibility:hidden!important}`;
  const bare = await shotWith(page, index, overlaysOff);
  // And as its file has it: the page may lift the photo, never dim it.
  const raw = await shotWith(
    page,
    index,
    `${overlaysOff}${scope},${scope} > picture,${scope} > picture > img{filter:none!important;opacity:1!important}`
  );
  // The section's own width: a classic scrollbar makes it the narrower.
  const { width, height } = hidden.info;
  const whole = { x: 0, y: 0, width, height };
  const lift = mean(luminances(bare, whole)) / mean(luminances(raw, whole));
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
  // Both sides, wherever the text sits: centered, or at the column's start
  // (`scrim-start`), a gutter from the photo's left edge. From 768 px of
  // viewport, as app.css's media query counts it.
  const sides = (viewport >= WIDE ? [0, width - PATCH] : []).map((x) => ({
    label: `side ${x}, ${Math.round(top)} to ${Math.round(bottom)}`,
    least: SIDE_KEPT,
    box: { x, y: top, width: PATCH, height: bottom - top },
  }));
  const dimmed = [...corners, ...sides].flatMap(({ box, label, least }) => {
    const kept = mean(luminances(hidden, box)) / mean(luminances(bare, box));
    // An empty patch, or a black bare one, gives NaN or Infinity: a fail.
    return Number.isFinite(kept) && kept >= least
      ? []
      : [`${label}: ${kept.toFixed(2)} of the photo`];
  });
  if (!(Number.isFinite(lift) && lift >= 1)) {
    dimmed.push(`the photo: ${lift.toFixed(2)} of its own light`);
  }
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
          ...(await measure(page, index, width)),
        ],
        Promise.resolve([])
      );
      await context.close();
      expect(failures, path).toEqual([]);
    });
  }
}
