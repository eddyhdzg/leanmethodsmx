import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import { parseBuildEnv } from "../src/lib/build-env";

// Brief 08: the language switch sits between search and the theme, on the
// desktop header and in the mobile menu, Spanish first. With English off
// (production and every default build) it is a muted button,
// aria-disabled, that leads nowhere; with English on (CI's `english` job
// builds with FEATURE_EN=true) it is the link to the page's translated
// slug. Each half runs on the build it describes: its list is empty on
// the other.

const ENGLISH = parseBuildEnv(process.env).FEATURE_EN;
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const PALETTE = "Buscar en el sitio";
const MENU = "Abrir menú";
/** The disabled switch's name: in the menu, and where it shows "EN". */
const SOON = "English, coming soon";
const SOON_SHORT = "EN, English, coming soon";
const THEME = /^Tema /u;
const CHANGE_LANGUAGE = /Cambiar idioma/u;
/** WCAG 2.0 to 2.2, A and AA, as layout.spec.ts. */
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const THEMES: ("light" | "dark")[] = ["light", "dark"];
/** A link to an English page (`/entrenamiento` starts with /en too). */
const EN_LINK = 'a[href="/en"], a[href^="/en/"], a[href^="/en#"]';
/** A first open fetches the palette's chunk. */
const FIRST_OPEN_MS = 15_000;

/** Each Spanish page and its English slug (src/i18n/url-patterns.ts). */
const PAIRS: [spanish: string, english: string][] = [
  ["/", "/en"],
  ["/entrenamiento/green-belt", "/en/training/green-belt"],
  ["/quienes-somos", "/en/about"],
];
const OFF: typeof PAIRS = ENGLISH ? [] : PAIRS;
const ON: typeof PAIRS = ENGLISH ? PAIRS : [];
/** The one page for the checks that need only one, on its build. */
const ONE_OFF = OFF.slice(1, 2);
const ONE_ON = ON.slice(1, 2);

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

/** `path` in `theme`, through the choice the theme toggle stores. */
async function gotoIn(page: Page, path: string, theme: "light" | "dark") {
  if (theme === "dark") {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
    });
  }
  await page.goto(path);
  await waitForHydration(page);
  // The stored choice took: a broken init script would scan light twice.
  const dark = await page.evaluate(() =>
    document.documentElement.classList.contains("dark")
  );
  expect(dark).toBe(theme === "dark");
}

/** TanStack deletes its bootstrap global once the page has hydrated. */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => !("$_TSR" in window));
}

/** The accessible names of the header's visible controls, in order. */
function headerControls(page: Page) {
  return page
    .getByRole("banner")
    .locator("a[aria-label], button[aria-label], button:has(.sr-only)")
    .evaluateAll((nodes) =>
      nodes
        .filter((node) => node instanceof HTMLElement && node.offsetParent)
        .map(
          (node) =>
            node.getAttribute("aria-label") ?? node.textContent?.trim() ?? ""
        )
    );
}

async function openMenu(page: Page) {
  await page.setViewportSize(PHONE);
  await waitForHydration(page);
  await page.getByRole("button", { name: MENU }).click();
  const menu = page.getByRole("dialog", { name: "Menú" });
  await expect(menu).toBeVisible();
  return menu;
}

async function openPalette(page: Page) {
  await waitForHydration(page);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: PALETTE });
  await expect(palette).toBeVisible({ timeout: FIRST_OPEN_MS });
  await palette.getByRole("combobox").fill("idioma");
  return palette;
}

test.describe("English off: the switch shows, disabled", () => {
  for (const [spanish] of OFF) {
    it(`${spanish}: between search and the theme, inert, no /en link`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(spanish);
      await waitForHydration(page);
      const control = page.getByRole("button", { name: SOON_SHORT });
      await expect(control).toBeVisible();
      await expect(control).toHaveText("EN");
      await expect(control).toHaveAttribute("aria-disabled", "true");
      await expect(control).toHaveAttribute("lang", "en");
      const names = await headerControls(page);
      const at = names.indexOf(SOON_SHORT);
      expect(names[at - 1]).toBe("Buscar");
      expect(names[at + 1]).toMatch(THEME);
      // Nothing points at English, which is a 404 until FEATURE_EN.
      await expect(page.locator(EN_LINK)).toHaveCount(0);
      await expect(page.locator('link[hreflang="en"]')).toHaveCount(0);
      // Playwright waits for an aria-disabled control to be enabled: force.
      await control.click({ force: true });
      await control.press("Enter");
      await expect(page).toHaveURL(spanish);
    });
  }

  for (const [spanish] of ONE_OFF) {
    it(`${spanish} at 390 px: the menu lists it, labeled, between search and the theme`, async ({
      page,
    }) => {
      await page.goto(spanish);
      const menu = await openMenu(page);
      const control = menu.getByRole("button", { name: SOON, exact: true });
      await expect(control).toHaveText("English");
      await expect(control).toHaveAttribute("aria-disabled", "true");
      await menu.getByRole("button", { name: "Buscar" }).focus();
      await page.keyboard.press("Tab");
      await expect(control).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(menu.getByRole("button", { name: THEME })).toBeFocused();
    });

    it(`${spanish}: the palette offers no language change`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(spanish);
      const palette = await openPalette(page);
      await expect(
        palette.getByRole("option", { name: CHANGE_LANGUAGE })
      ).toHaveCount(0);
    });
  }
});

test.describe("English on: the switch goes to the same page", () => {
  for (const [spanish, english] of ON) {
    it(`${spanish} and ${english} switch to each other`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(spanish);
      await expect(page.locator('link[hreflang="en"]')).toHaveCount(1);
      // A plain link, in the prerendered HTML: it works before hydration.
      // Named by what it shows first ("EN, English"), as axe asks.
      await page
        .getByRole("link", { exact: true, name: "EN, English" })
        .click();
      await expect(page).toHaveURL(english);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      const back = page.getByRole("link", { exact: true, name: "ES, Español" });
      await expect(back).toHaveText("ES");
      // From the keyboard too.
      await back.focus();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(spanish);
      await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
    });
  }

  for (const [spanish, english] of ONE_ON) {
    it(`${spanish}: the palette's Cambiar idioma goes to ${english}`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(spanish);
      const palette = await openPalette(page);
      await palette.getByRole("option", { name: CHANGE_LANGUAGE }).click();
      await expect(page).toHaveURL(english);
    });

    it(`${spanish} at 390 px: the menu's link switches too`, async ({
      page,
    }) => {
      await page.goto(spanish);
      const menu = await openMenu(page);
      await menu.getByRole("link", { name: "English" }).click();
      await expect(page).toHaveURL(english);
    });
  }

  // Brief 08: axe on these pages, light and dark, with the switch a link
  // (a11y.spec.ts scans every page with it off).
  for (const path of ON.flat()) {
    for (const theme of THEMES) {
      it(`${path} has no axe violations in ${theme}`, async ({ page }) => {
        await page.setViewportSize(DESKTOP);
        await gotoIn(page, path, theme);
        expect(await axeViolations(page)).toEqual([]);
      });
    }
  }
});
