import { inflateSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { z } from "zod";

// Brief 01's acceptance criteria: the shell (header, mobile menu, footer),
// the theme, the fonts, the icons and the tap targets. Each test sets its own
// viewport or color scheme, so both projects run the same checks.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LOGO = "Lean Methods México";
const MENU = "Abrir menú";
const PHONE = { width: 360, height: 740 };
const LIGHT = "rgb(255, 255, 255)";
/** `--background` in `.dark` (#0b1d2a). */
const DARK = [11, 29, 42];
const DARK_CLASS = /dark/u;
const OK = / 200$/u;
const CONSULTORIA = /\/consultoria$/u;
const SCRIPT_FILES = /\/assets\/.+\.js$/u;
const WOFF2 = /\.woff2$/u;
const PRELOADED_FONT = /\/(?:nunito-sans|montserrat)-latin-wght-normal-/u;
const TAB_PRESSES = 12;
const MOBILE_NAV_CHUNK = /\/assets\/mobile-nav-[\w-]+\.js$/u;
/** What a client navigation imports to fetch the next page (page-data.ts). */
const PAGE_FETCH_CHUNK = /\/assets\/(?:fetch-page|createServerFn)-[\w-]+\.js$/u;
/** /consultoria's own route chunk, which hydration imports. */
const CONSULTORIA_CHUNK = /\/assets\/consultoria-[\w-]+\.js$/u;
const SETTLE_MS = 2000;
/** `--brand-navy` (#116498): the pre-footer band on light. */
const NAVY = "rgb(17, 100, 152)";
const CTA_TITLE = /listo para resolverlo/iu;

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

function bodyBackground(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

async function openMenu(page: Page) {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await page.getByRole("button", { name: MENU }).click();
  const menu = page.getByRole("dialog", { name: "Menú" });
  await expect(menu).toBeVisible();
  return menu;
}

/** Presses Tab `times` times; for each press, is focus inside `container`? */
async function tabInside(
  page: Page,
  container: Locator,
  times: number
): Promise<boolean[]> {
  if (times === 0) {
    return [];
  }
  await page.keyboard.press("Tab");
  // Base UI's focus guards hand focus back on the next frame.
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      })
  );
  const inside = await container.evaluate((node) =>
    node.contains(document.activeElement)
  );
  return [inside, ...(await tabInside(page, container, times - 1))];
}

/** Width and height from a PNG's IHDR chunk. */
function pngSize(png: Buffer) {
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

/**
 * The first pixel of a PNG, as [r, g, b]. With nothing to its left or above,
 * every PNG row filter leaves that pixel's bytes as they are.
 */
function firstPixel(png: Buffer) {
  const data: Buffer[] = [];
  let offset = 8;
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    if (png.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      data.push(png.subarray(offset + 8, offset + 8 + length));
    }
    offset += length + 12;
  }
  return [...inflateSync(Buffer.concat(data)).subarray(1, 4)];
}

/** Visible controls smaller than 44 x 44 px (sr-only ones are 1 px). */
function smallTargets() {
  const selector =
    "a[href], button, input, select, textarea, [role='button'], [tabindex]:not([tabindex='-1'])";
  return [...document.querySelectorAll(selector)].flatMap((element) => {
    const { width, height } = element.getBoundingClientRect();
    const shown = width > 1 && height > 1;
    return shown && (width < 43.5 || height < 43.5)
      ? [`${element.outerHTML.slice(0, 80)} ${width}x${height}`]
      : [];
  });
}

for (const width of [360, 768, 1280]) {
  test(`header, logo and footer fit at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(
      page.getByRole("banner").getByRole("img", { name: LOGO })
    ).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    // Against the requested width too: a phone emulation zooms out to fit
    // wide content, which hides the overflow from clientWidth alone.
    const overflow = await page.evaluate((viewport) => {
      const { clientWidth, scrollWidth } = document.documentElement;
      return scrollWidth - Math.min(clientWidth, viewport);
    }, width);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

/** A locator's box, failing the test when it is not rendered. */
async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found).not.toBeNull();
  return found ?? { x: 0, y: 0, width: 0, height: 0 };
}

test("from 1024 px the logo is centered over the nav, search and theme at its right", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const banner = page.getByRole("banner");
  const logo = await box(banner.getByRole("img", { name: LOGO }));
  const nav = await box(banner.getByRole("navigation", { name: "Principal" }));
  const search = await box(banner.getByRole("button", { name: "Buscar" }));
  const theme = await box(banner.getByRole("button", { name: "Tema oscuro" }));
  const center = await page.evaluate(
    () => document.documentElement.clientWidth / 2
  );
  expect(Math.abs(logo.x + logo.width / 2 - center)).toBeLessThanOrEqual(2);
  expect(logo.width).toBeGreaterThanOrEqual(170);
  expect(logo.width).toBeLessThanOrEqual(190);
  expect(nav.y).toBeGreaterThanOrEqual(logo.y + logo.height);
  for (const icon of [search, theme]) {
    expect(icon.x).toBeGreaterThan(logo.x + logo.width);
    expect(icon.y + icon.height).toBeLessThanOrEqual(nav.y);
  }
  await expect(page.getByRole("button", { name: MENU })).toBeHidden();
});

test("below 1024 px the logo sits on the left, 140 px or wider, beside the hamburger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const banner = page.getByRole("banner");
  const logo = await box(banner.getByRole("img", { name: LOGO }));
  const menu = await box(page.getByRole("button", { name: MENU }));
  expect(logo.width).toBeGreaterThanOrEqual(140);
  expect(logo.x).toBeLessThanOrEqual(24);
  expect(menu.x).toBeGreaterThan(logo.x + logo.width);
  await expect(
    banner.getByRole("navigation", { name: "Principal" })
  ).toBeHidden();
});

test("a navy call to action closes the page, except on /contacto", async ({
  page,
}) => {
  await page.goto("/");
  const title = page.getByRole("heading", { level: 2, name: CTA_TITLE });
  const band = page.locator("section", { has: title });
  expect(
    await band.evaluate((node) => getComputedStyle(node).backgroundColor)
  ).toBe(NAVY);
  await expect(band.getByRole("link", { name: "Escríbenos" })).toHaveAttribute(
    "href",
    "/contacto"
  );
  // /contacto keeps its own "Escríbenos por WhatsApp" link: look for the band.
  await page.goto("/contacto");
  await expect(
    page.getByRole("heading", { level: 2, name: CTA_TITLE })
  ).toHaveCount(0);
});

test("the footer is white in light, under the navy band", async ({ page }) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  expect(
    await footer.evaluate((node) => getComputedStyle(node).backgroundColor)
  ).toBe(LIGHT);
  await expect(footer.getByRole("img", { name: LOGO })).toBeVisible();
});

test("the skip link is the first stop and lands on the content", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Saltar al contenido" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("every header and footer link has a page behind it", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const hrefs = await page
    .locator("header a[href^='/'], footer a[href^='/']")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const statuses = await Promise.all(
    [...new Set(hrefs)].map(
      async (href) => `${href} ${(await request.get(href ?? "")).status()}`
    )
  );
  expect(statuses.length).toBeGreaterThanOrEqual(6);
  for (const status of statuses) {
    expect(status).toMatch(OK);
  }
});

test("at 360 px the hamburger opens a Sheet that keeps Tab inside and gives focus back on Esc", async ({
  page,
}) => {
  const menu = await openMenu(page);
  // More presses than the menu has controls, so focus has to wrap around.
  expect(await tabInside(page, menu, TAB_PRESSES)).not.toContain(false);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: MENU })).toBeFocused();
});

test("the mobile menu's code loads on the first tap, not with the page", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") {
      scripts.push(request.url());
    }
  });
  await page.setViewportSize(PHONE);
  await page.goto("/");
  await expect(page.getByRole("button", { name: MENU })).toBeVisible();
  expect(scripts.filter((url) => MOBILE_NAV_CHUNK.test(url))).toEqual([]);
  await page.getByRole("button", { name: MENU }).click();
  await expect(page.getByRole("dialog", { name: "Menú" })).toBeVisible();
  expect(scripts.filter((url) => MOBILE_NAV_CHUNK.test(url))).toHaveLength(1);
});

test("the mobile menu closes when a link navigates", async ({ page }) => {
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: "Consultoría" }).click();
  await expect(page).toHaveURL(CONSULTORIA);
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Consultoría"
  );
});

test("a menu chunk that fails to load reloads the page instead of breaking it", async ({
  page,
}) => {
  // A tab older than the last deploy asks for a chunk that no longer exists.
  await page.route(MOBILE_NAV_CHUNK, (route) => route.abort());
  await page.setViewportSize(PHONE);
  await page.goto("/");
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: MENU }).click();
  await reloaded;
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Cada problema tiene una solución"
  );
});

test("a page fetch whose chunk is gone loads the next page instead of the error", async ({
  page,
}) => {
  // The chunk stays blocked after the reload too: the new page must render
  // without it, or this would reload forever.
  await page.route(PAGE_FETCH_CHUNK, (route) => route.abort());
  await page.goto("/");
  const reloaded = page.waitForEvent("load");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Consultoría" })
    .click();
  await reloaded;
  await expect(page).toHaveURL(CONSULTORIA);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Consultoría"
  );
});

test("a chunk that never loads ends on the error page, not a reload loop", async ({
  page,
}) => {
  // Blocked, or missing from a deploy: no reload brings it back. TanStack
  // Router reloads once for its route chunk, RouteError once more, then stop.
  await page.route(CONSULTORIA_CHUNK, (route) => route.abort());
  let loads = 0;
  page.on("load", () => {
    loads += 1;
  });
  await page.goto("/consultoria");
  // Until a whole SETTLE_MS passes with no load; a loop never gets there.
  await expect
    .poll(
      async () => {
        const before = loads;
        await page
          .waitForEvent("load", { timeout: SETTLE_MS })
          .catch(() => null);
        return loads === before;
      },
      { intervals: [0], timeout: 6 * SETTLE_MS }
    )
    .toBe(true);
  expect(loads).toBeLessThanOrEqual(3);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Algo salió mal"
  );
});

test("tapping the page already shown closes the mobile menu", async ({
  page,
}) => {
  const menu = await openMenu(page);
  await menu.getByRole("link", { name: "Inicio" }).click();
  await expect(menu).toBeHidden();
});

test("every control is at least 44 x 44 px on a phone, menu open or closed", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  expect(await page.evaluate(smallTargets)).toEqual([]);
  await openMenu(page);
  expect(await page.evaluate(smallTargets)).toEqual([]);
});

test("the open mobile menu has no axe violations", async ({ page }) => {
  await openMenu(page);
  expect(await axeViolations(page)).toEqual([]);
});

test("the theme is light on a fresh profile, even when the OS is dark", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(DARK_CLASS);
  expect(await bodyBackground(page)).toBe(LIGHT);
});

test("the toggle goes dark, stays dark with no flash, and clears to light", async ({
  context,
  page,
}) => {
  // Wide, so the toggle is in the header rather than in the menu.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Tema oscuro" });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveClass(DARK_CLASS);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

  // Reload with every script file blocked, so the first paint is the HTML and
  // its inline head script alone: it must already be dark.
  await context.route(SCRIPT_FILES, (route) => route.abort());
  await page.reload();
  const shot = await page.screenshot({
    clip: { x: 0, y: 0, width: 1, height: 1 },
  });
  expect(firstPixel(shot)).toEqual(DARK);
  await context.unroute(SCRIPT_FILES);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(DARK_CLASS);
  expect(await bodyBackground(page)).toBe(LIGHT);
});

// home.spec.ts covers the light home and the light 404.
test("a placeholder page has no axe violations in light", async ({ page }) => {
  await page.goto("/consultoria");
  await expect(page.locator("html")).not.toHaveClass(DARK_CLASS);
  expect(await axeViolations(page)).toEqual([]);
});

for (const path of ["/", "/consultoria", "/no-existe-esta-pagina"]) {
  test(`${path} has no axe violations in dark`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
    });
    await page.goto(path);
    await expect(page.locator("html")).toHaveClass(DARK_CLASS);
    expect(await axeViolations(page)).toEqual([]);
  });
}

test("fonts are our own WOFF2 files, and only the body and UI ones preload", async ({
  baseURL,
  page,
}) => {
  const { origin } = new URL(baseURL ?? "http://localhost");
  const fonts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "font") {
      fonts.push(request.url());
    }
  });
  await page.goto("/", { waitUntil: "load" });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  expect(fonts.length).toBeGreaterThan(0);
  for (const font of fonts) {
    expect(font.startsWith(`${origin}/assets/`)).toBe(true);
    expect(font).toMatch(WOFF2);
  }
  const preloads = await page
    .locator("link[rel='preload'][as='font']")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(preloads).toHaveLength(2);
  for (const href of preloads) {
    expect(href).toMatch(PRELOADED_FONT);
  }
});

const Manifest = z.object({
  icons: z.array(z.object({ sizes: z.string(), src: z.string() })).min(3),
});

test("serves the favicon, the touch icon and the manifest's icons", async ({
  request,
}) => {
  const ico = await request.get("/favicon.ico");
  expect(ico.status()).toBe(200);
  // ICONDIR: reserved 0, type 1 (icon), then the image count.
  const icoBody = await ico.body();
  expect([icoBody.readUInt16LE(0), icoBody.readUInt16LE(2)]).toEqual([0, 1]);
  expect(icoBody.readUInt16LE(4)).toBeGreaterThanOrEqual(2);

  const touch = await request.get("/apple-touch-icon.png");
  expect(touch.status()).toBe(200);
  expect(pngSize(await touch.body())).toEqual([180, 180]);

  const manifest = await request.get("/site.webmanifest");
  expect(manifest.status()).toBe(200);
  const { icons } = Manifest.parse(await manifest.json());
  const served = await Promise.all(
    icons.map(async (icon) => {
      const response = await request.get(icon.src);
      const size = pngSize(await response.body()).join("x");
      return `${icon.src} ${response.status()} ${size}`;
    })
  );
  expect(served).toEqual(icons.map((icon) => `${icon.src} 200 ${icon.sizes}`));
});
