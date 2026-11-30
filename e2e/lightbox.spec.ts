import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

// Brief 09 §4: a dense image (here the MX levels diagram on ¿Qué programa
// elegir?, and the program table's original drawing) opens full size in
// an accessible lightbox. Run by the `lightbox-desktop` (1440 x 900) and
// `lightbox-phone` (390 x 844, touch) projects (playwright.config.ts).

const PAGE = "/entrenamiento/que-programa-elegir";
const DIAGRAM =
  "Certificación Internacional Lean Seis Sigma: niveles Champion, Yellow Belt, Green Belt, Upgrade y Black Belt";
const TRIGGER = `Ampliar imagen: ${DIAGRAM}`;
const ORIGINAL = "Ver imagen original";
const TABLE_DRAWING = /^Tabla de programas: /u;
const CLOSE = "Cerrar";
/** Pinch zoom allowed: `pan-x pan-y pinch-zoom`, which Chromium reports
 * as its shorthand, `manipulation`. */
const PINCH = /pinch-zoom|manipulation/u;
/** WCAG 2.0 to 2.2, A and AA, and best practices, as a11y.spec.ts. */
const TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];
/** More presses than the page has stops above the diagram. */
const MAX_TABS = 60;
/** The first open fetches the dialog's chunk. */
const FIRST_OPEN_MS = 15_000;
/** The dialog's own chunk, named after lightbox-dialog.tsx. */
const DIALOG_CHUNK = /\/assets\/lightbox-dialog-[\w-]+\.js$/u;
/** Keys that walk the dialog's stops both ways, past either end. */
const WALK = ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"];

/** TanStack deletes its bootstrap global once the page has hydrated. */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => !("$_TSR" in window));
}

/**
 * Waits until React has hydrated `element` (it marks each element it has
 * with its props, `__reactProps$…`). The diagram and the table load their
 * code after the page's own (lazy-training-blocks.tsx): until then their
 * buttons are the prerendered markup, and a tap does nothing.
 */
async function waitUntilLive(element: Locator) {
  await expect
    .poll(() =>
      element.evaluate((node) =>
        Object.keys(node).some((key) => key.startsWith("__reactProps$"))
      )
    )
    .toBe(true);
}

/** Presses Tab until `target` has focus, one press at a time. */
async function tabTo(page: Page, target: Locator, left = MAX_TABS) {
  const focused = await target.evaluate(
    (node) => node === document.activeElement
  );
  if (focused || left === 0) {
    return;
  }
  await page.keyboard.press("Tab");
  await tabTo(page, target, left - 1);
}

/**
 * Presses each key in turn, and after each one expects focus inside `box`.
 * Base UI's focus guards hand it back a frame after a press, so a check
 * waits for focus to settle: focus left outside fails it.
 */
async function walkInside(page: Page, box: Locator, keys: string[]) {
  const [key, ...rest] = keys;
  if (key === undefined) {
    return;
  }
  await page.keyboard.press(key);
  await expect
    .poll(() => box.evaluate((node) => node.contains(document.activeElement)))
    .toBe(true);
  await walkInside(page, box, rest);
}

/** Whether the page behind is locked: its scroller hides its overflow. */
function pageLocked(page: Page) {
  return page.evaluate(() =>
    [document.documentElement, document.body].some((element) =>
      ["hidden", "clip"].includes(getComputedStyle(element).overflowY)
    )
  );
}

function dialog(page: Page, name: string | RegExp = DIAGRAM) {
  return page.getByRole("dialog", { name });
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

async function openPage(page: Page, theme: "light" | "dark" = "light") {
  if (theme === "dark") {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
    });
  }
  await page.goto(PAGE);
  await waitForHydration(page);
  const trigger = page.getByRole("button", { name: TRIGGER });
  await waitUntilLive(trigger);
  return trigger;
}

test("Tab reaches the diagram, Enter opens it named by its alt text, and its full-size file loads only then", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  const trigger = await openPage(page);
  await tabTo(page, trigger);
  await expect(trigger).toBeFocused();
  const before = requests.length;
  await page.keyboard.press("Enter");
  const open = dialog(page);
  await expect(open).toBeVisible({ timeout: FIRST_OPEN_MS });
  const full = page.getByRole("img", { name: DIAGRAM }).last();
  await expect(full).toBeVisible();
  const source = (await full.getAttribute("src")) ?? "";
  expect(source).not.toBe("");
  const fetched = requests.map((url) => new URL(url).pathname);
  // Nothing of the full-size file before the press, then the file.
  expect(fetched.slice(0, before)).not.toContain(source);
  await expect
    .poll(() => requests.map((url) => new URL(url).pathname))
    .toContain(source);
});

test("Esc, the close button and the veil each close it, focus back on the trigger", async ({
  page,
}) => {
  const trigger = await openPage(page);
  await trigger.click();
  await expect(dialog(page)).toBeVisible({ timeout: FIRST_OPEN_MS });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await dialog(page).getByRole("button", { name: CLOSE }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(dialog(page)).toBeVisible();
  // The veil around the image: the screen's corner.
  await page.mouse.click(4, 4);
  await expect(dialog(page)).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("its code loads on the first open; focus moves in and stays there, and the page behind cannot scroll until it closes", async ({
  page,
}) => {
  const chunks: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (DIALOG_CHUNK.test(path)) {
      chunks.push(path);
    }
  });
  const trigger = await openPage(page);
  expect(chunks).toEqual([]);
  expect(await pageLocked(page)).toBe(false);
  await trigger.click();
  const open = dialog(page);
  await expect(open).toBeVisible({ timeout: FIRST_OPEN_MS });
  expect(chunks.length).toBeGreaterThan(0);
  await expect
    .poll(() => open.evaluate((node) => node.contains(document.activeElement)))
    .toBe(true);
  await walkInside(page, open, WALK);
  expect(await pageLocked(page)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(open).toBeHidden();
  await expect.poll(() => pageLocked(page)).toBe(false);
});

const THEMES: ("light" | "dark")[] = ["light", "dark"];
for (const theme of THEMES) {
  test(`axe finds nothing in the open dialog (${theme})`, async ({ page }) => {
    const trigger = await openPage(page, theme);
    await trigger.click();
    await expect(dialog(page)).toBeVisible({ timeout: FIRST_OPEN_MS });
    const results = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(TAGS)
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}

test("opening and closing it shifts nothing on the page", async ({ page }) => {
  const trigger = await openPage(page);
  await trigger.scrollIntoViewIfNeeded();
  const shiftBefore = await layoutShift(page);
  await trigger.click();
  await expect(dialog(page)).toBeVisible({ timeout: FIRST_OPEN_MS });
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  expect(await layoutShift(page)).toBe(shiftBefore);
});

test("at 390 px it fits the screen, its close button is 44 px or more, and pinch zoom stays on", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const trigger = await openPage(page);
  await trigger.click();
  const open = dialog(page);
  await expect(open).toBeVisible({ timeout: FIRST_OPEN_MS });
  const fits = await open.evaluate((node) => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return (
      left >= 0 &&
      top >= 0 &&
      right <= window.innerWidth &&
      bottom <= window.innerHeight
    );
  });
  expect(fits).toBe(true);
  const close = await open.getByRole("button", { name: CLOSE }).boundingBox();
  expect(close?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(close?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(
    await open.evaluate((node) => getComputedStyle(node).touchAction)
  ).toMatch(PINCH);
  const viewport =
    (await page.locator('meta[name="viewport"]').getAttribute("content")) ?? "";
  expect(viewport).not.toContain("user-scalable=no");
});

test("a tap on the image shows it at its natural size, and another fits it again", async ({
  page,
}) => {
  const trigger = await openPage(page);
  await trigger.click();
  const toggle = dialog(page).getByRole("button", {
    name: "Ver a tamaño real",
  });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const natural = await dialog(page)
    .getByRole("img", { name: DIAGRAM })
    .evaluate((image) =>
      image instanceof HTMLImageElement
        ? image.getBoundingClientRect().width === image.naturalWidth
        : false
    );
  expect(natural).toBe(true);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("Ver imagen original opens the program table's MX drawing", async ({
  page,
}) => {
  await page.goto("/entrenamiento");
  await waitForHydration(page);
  const button = page.getByRole("button", { name: ORIGINAL });
  await waitUntilLive(button);
  await button.click();
  const open = dialog(page, TABLE_DRAWING);
  await expect(open).toBeVisible({ timeout: FIRST_OPEN_MS });
  await expect(open.getByRole("img", { name: TABLE_DRAWING })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
});
