import type { Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import { parseBuildEnv } from "../src/lib/build-env";

// Briefs 08 and 11: the language switch sits between search and the theme
// on the desktop header, in the mobile menu and in the footer, Spanish
// first. With English on (CI, previews and production build with
// FEATURE_EN=true) it is the link to the page's translated slug; off (CI's
// `spanish-only` job) a muted button, aria-disabled, that leads nowhere.
// Each half runs on the build it describes: its list is empty on the other.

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
/** A link to an English page (`/entrenamiento` starts with /en too). */
const EN_LINK = 'a[href="/en"], a[href^="/en/"], a[href^="/en#"]';
/** A first open fetches the palette's chunk. */
const FIRST_OPEN_MS = 15_000;
const LANG_ES = "es-MX";

/** Each Spanish page and its English slug (src/i18n/url-patterns.ts). */
const PAIRS = [
  ["/", "/en"],
  ["/entrenamiento/green-belt", "/en/training/green-belt"],
  ["/quienes-somos", "/en/about"],
] as const;
const OFF = ENGLISH ? [] : PAIRS;
const ON = ENGLISH ? PAIRS : [];
/** The one page for the checks that need only one, on its build. */
const ONE_OFF = OFF.slice(1, 2);
const ONE_ON = ON.slice(1, 2);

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

  for (const [spanish, english] of ON) {
    it(`${spanish} and ${english} link each other in the prerendered HTML`, async ({
      request,
    }) => {
      // No JavaScript: the header's and the footer's links are in the HTML
      // the server sends (the mobile menu loads on its first tap).
      const footer = (html: string) => html.slice(html.indexOf("<footer"));
      const there = await (await request.get(spanish)).text();
      expect(there.split(`href="${english}"`).length).toBeGreaterThanOrEqual(3);
      expect(footer(there)).toContain(`href="${english}"`);
      const back = await (await request.get(english)).text();
      expect(back.split(`href="${spanish}"`).length).toBeGreaterThanOrEqual(3);
      expect(footer(back)).toContain(`href="${spanish}"`);
    });

    it(`${spanish} and ${english}: the footer's link switches both ways`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(spanish);
      const footer = page.getByRole("contentinfo");
      await footer.getByRole("link", { exact: true, name: "English" }).click();
      await expect(page).toHaveURL(english);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await page
        .getByRole("contentinfo")
        .getByRole("link", { exact: true, name: "Español" })
        .click();
      await expect(page).toHaveURL(spanish);
      await expect(page.locator("html")).toHaveAttribute("lang", LANG_ES);
    });

    it(`${spanish} and ${english} at 390 px: the menu's link switches both ways`, async ({
      page,
    }) => {
      await page.goto(spanish);
      const menu = await openMenu(page);
      await menu.getByRole("link", { exact: true, name: "English" }).click();
      await expect(page).toHaveURL(english);
      await waitForHydration(page);
      await page.getByRole("button", { name: "Open menu" }).click();
      const englishMenu = page.getByRole("dialog", { name: "Menu" });
      await expect(englishMenu).toBeVisible();
      await englishMenu
        .getByRole("link", { exact: true, name: "Español" })
        .click();
      await expect(page).toHaveURL(spanish);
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
  }

  for (const [spanish, english] of ON.filter(
    ([path]) => path === "/quienes-somos"
  )) {
    it(`${spanish}: a section's anchor goes along, the same in both languages`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(`${spanish}#mensaje-del-director`);
      await waitForHydration(page);
      await page
        .getByRole("link", { exact: true, name: "EN, English" })
        .click();
      await expect(page).toHaveURL(`${english}#mensaje-del-director`);
      await expect(page.locator("#mensaje-del-director")).toBeInViewport();
    });
  }
});

test("a first visit to / stays Spanish, whatever the browser's language", async ({
  request,
}) => {
  const response = await request.get("/", {
    headers: { "Accept-Language": "en-US,en;q=0.9" },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(200);
  expect(response.headers().location).toBeUndefined();
  expect(await response.text()).toContain(`<html lang="${LANG_ES}"`);
});
