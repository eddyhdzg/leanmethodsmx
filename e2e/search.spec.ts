import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import { z } from "zod";
import { readContent } from "../src/content/read-content";
import { parseBuildEnv, siteFor } from "../src/lib/build-env";

// Brief 03's acceptance criteria: the palette (keys, buttons, results,
// keyboard, axe, lazy loading), /.well-known/search and the agent:* tags.
// Content-agnostic: the M0 fixtures today, brief 02's pages once it lands.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHONE = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 800 };
const PALETTE = "Buscar en el sitio";
const ENGLISH_PALETTE = "Search the site";
const PALETTE_CHUNK = /\/assets\/command-palette-[\w-]+\.js$/u;
const INDEX_FILE = /\/search\/es\.json$/u;
const CONTACTO = /\/contacto$/u;
const SECTION = /^## \S+\.md \(score: \d\.\d{3}\)$/mu;
const PRIVATE_SECTION = /^## \/(?:admin|api)\b/mu;
const PRIVATE_PATH = /^\/(?:admin|api)(?:\/|$)/u;
const ENDPOINT = "/.well-known/search";
const ENGLISH_PAGE = /^\/en(?:\/|$)/u;
const GREEN_BELT = /Green Belt/u;
const GREEN_BELT_PROGRAM = /^Green Belt/u;
// A page title with brief 02's content, the home's summary with M0's.
const PLANEACION = /planeación estratégica/iu;
const CALENDARIO_RESULTS = /^# Search results for: "calendario"\n/u;
const SEARCH_ERROR = /^# Search error/u;
const COPY_EMAIL = /^Copiar correo/u;
const FIRST_SECTION = /^## (?<path>\S+\.md) \(score: \d\.\d{3}\)$/mu;
const DIACRITICS = /\p{Diacritic}/gu;
/** Where a program without a page of its own leads (build-index.ts). */
const TRAINING = "/entrenamiento";
const FIRST_OPEN_MS = 15_000;
const LOADING = "Cargando la búsqueda…";
const NO_RESULTS = "No encontramos resultados.";
const CYCLE_MS = 20_000;
/** The email PUBLIC_CONTACT gave this build (CI's is made up), or null. */
const PUBLIC_EMAIL = parseBuildEnv(process.env).PUBLIC_CONTACT?.email ?? null;
/** The English home, on a build that has it (FEATURE_EN). */
const ENGLISH_HOMES = parseBuildEnv(process.env).FEATURE_EN ? ["/en"] : [];

const Index = z.object({
  locale: z.literal("es"),
  docs: z.array(z.object({ path: z.string(), title: z.string() })).min(1),
});

/** What a visitor types without accents: NFD, marks stripped, lowercase. */
function accentFree(text: string): string {
  return text.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}

/** A page's Markdown twin: `/` is /index.md, the rest their path plus .md. */
function twinOf(path: string): string {
  return path === "/" ? "/index.md" : `${path}.md`;
}

/** A query and the first result it must give. */
interface Typed {
  path: string;
  query: string;
  title: string;
}

// The content this build indexed, read as content.spec.ts reads it.
const content = readContent();
const spanish = content.pages.filter((p) => p.locale === "es");
/** Every Spanish page by its title. A program's page is listed as the program. */
const PAGE_TITLES: Typed[] = spanish.map((p) => ({
  path: p.path,
  query: accentFree(p.title),
  title:
    content.programs.find((program) => program.slug === p.id)?.name ?? p.title,
}));
/** Every program by its name, at its page or else /entrenamiento. */
const PROGRAM_NAMES: Typed[] = content.programs.map((p) => ({
  path: spanish.find((s) => s.id === p.slug)?.path ?? TRAINING,
  query: accentFree(p.name),
  title: p.name,
}));
const TYPED = [...PAGE_TITLES, ...PROGRAM_NAMES];
/** Opened with Enter: a page no program stands for, then a program. */
const OPENED = [
  PAGE_TITLES.find(
    (typed) =>
      typed.path !== "/" &&
      !PROGRAM_NAMES.some((named) => named.path === typed.path)
  ),
  PROGRAM_NAMES[0],
].filter((typed) => typed !== undefined);

/** The host the build put in its pages (siteFor), or the deployed preview. */
function builtOrigin(): string {
  const external = process.env.BASE_URL;
  return external
    ? new URL(external).origin
    : siteFor(parseBuildEnv(process.env)).url;
}

function palette(page: Page) {
  return page.getByRole("dialog", { name: PALETTE });
}

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

/**
 * Presses `key` and checks focus ends in the palette. Past either end it
 * lands on one of Base UI's focus guards, just outside the dialog, which hand
 * it back inside on the next frame; focus that escaped would stay out.
 */
async function keyStaysInside(page: Page, key: string) {
  await page.keyboard.press(key);
  await expect
    .poll(() =>
      palette(page).evaluate((node) => node.contains(document.activeElement))
    )
    .toBe(true);
}

/**
 * Presses `key` until focus comes back around to the palette's input,
 * checking after every press that it ends inside the palette.
 */
async function cyclesBackInside(page: Page, key: string) {
  const input = page.getByRole("combobox");
  await expect(async () => {
    await keyStaysInside(page, key);
    await expect(input).toBeFocused({ timeout: 500 });
  }).toPass({ timeout: CYCLE_MS });
}

/** TanStack deletes its bootstrap global once the page has hydrated. */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => !("$_TSR" in window));
}

async function openWithKeys(page: Page, keys: string) {
  await page.keyboard.press(keys);
  // A key can come before hydration (the launcher counts it, React shows it
  // after), then the first open fetches the palette's chunk: on a cold,
  // busy server that has run past the default 5 s.
  await expect(palette(page)).toBeVisible({ timeout: FIRST_OPEN_MS });
}

/** Runs `step` on each item, one after another: they share one palette. */
async function inTurn<T>(
  items: readonly T[],
  step: (item: T) => Promise<void>
): Promise<void> {
  await items.reduce<Promise<void>>(async (previous, item) => {
    await previous;
    await step(item);
  }, Promise.resolve());
}

test.describe("the search palette", () => {
  for (const keys of ["Meta+k", "Control+k"]) {
    it(`${keys} opens it on desktop, and Esc closes it`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto("/");
      await openWithKeys(page, keys);
      await expect(page.getByRole("combobox")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(palette(page)).toBeHidden();
    });
  }

  it("/ opens it, except while typing in a text field", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/contacto");
    await openWithKeys(page, "/");
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();

    const name = page.getByLabel("Nombre");
    await name.click();
    await page.keyboard.type("a/b");
    await expect(name).toHaveValue("a/b");
    await expect(palette(page)).toBeHidden();
  });

  it("the header search button opens it at 360 px", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/");
    await page
      .getByRole("banner")
      .getByRole("button", { name: "Buscar" })
      .click();
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await expect(
      page.getByRole("banner").getByRole("button", { name: "Buscar" })
    ).toBeFocused();
  });

  it("the 404 page's search button opens it", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/no-existe-esta-pagina");
    const trigger = page.getByRole("main").getByRole("button", {
      name: "Buscar",
    });
    await trigger.click();
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  // Each project's own viewport: Desktop Chrome, then Pixel 7. The dialog is
  // Base UI's (cmdk's Radix one is a stub that throws if anything renders it).
  it("keeps Tab and Shift+Tab inside, closes on Esc and gives focus back", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = page
      .getByRole("banner")
      .getByRole("button", { name: "Buscar" });
    await trigger.click();
    await expect(palette(page)).toBeVisible({ timeout: FIRST_OPEN_MS });
    await expect(page.getByRole("combobox")).toBeFocused();
    // Around to the input again both ways, however many stops it has.
    await cyclesBackInside(page, "Tab");
    await cyclesBackInside(page, "Shift+Tab");
    await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  it("the mobile menu's search button swaps the menu for it", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/");
    // The hamburger, unlike the search triggers, only answers once hydrated.
    await waitForHydration(page);
    await page.getByRole("button", { name: "Abrir menú" }).click();
    const menu = page.getByRole("dialog", { name: "Menú" });
    await menu.getByRole("button", { name: "Buscar" }).click();
    await expect(menu).toBeHidden();
    await expect(palette(page)).toBeVisible();
    // The closing menu hands focus back to its trigger; the palette keeps it.
    expect(
      await palette(page).evaluate((node) =>
        node.contains(document.activeElement)
      )
    ).toBe(true);
    await page.getByRole("combobox").fill("green");
    await expect(
      palette(page).getByRole("option", { name: GREEN_BELT }).first()
    ).toBeVisible();
  });

  it("finds accent-free planeacion and green", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await openWithKeys(page, "Control+k");
    const input = page.getByRole("combobox");

    await input.fill("planeacion");
    await expect(
      palette(page).getByRole("option", { name: PLANEACION }).first()
    ).toBeVisible();

    await input.fill("green");
    const programs = palette(page).getByRole("group", { name: "Programas" });
    await expect(
      programs.getByRole("option", { name: GREEN_BELT_PROGRAM })
    ).toBeVisible();
  });

  it("puts every page and program first for its title typed without accents", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await openWithKeys(page, "Control+k");
    const input = page.getByRole("combobox");
    const first = palette(page).getByRole("option").first();
    // The title line alone: the option's name adds the snippet under it.
    const firstTitle = first.locator("span > span").first();
    // Every live doc is listed once the index is in.
    await expect(first).toBeVisible({ timeout: FIRST_OPEN_MS });
    await inTurn(TYPED, async ({ query, title }) => {
      await input.fill(query);
      await expect(firstTitle, query).toHaveText(title);
    });

    // Enter opens the first option; it closes the palette, so each reopens.
    expect(OPENED).toHaveLength(2);
    await page.keyboard.press("Escape");
    await inTurn(OPENED, async ({ path, query, title }) => {
      await openWithKeys(page, "Control+k");
      await input.fill(query);
      await expect(firstTitle, query).toHaveText(title);
      await expect(first).toHaveAttribute("aria-selected", "true");
      const url = new URL(path, page.url()).href;
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(url);
      await expect(palette(page)).toBeHidden();
    });
  });

  it("says when nothing matches, and stops once something does", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await openWithKeys(page, "Control+k");
    const input = page.getByRole("combobox");
    const options = palette(page).getByRole("option");
    await expect(options.first()).toBeVisible({ timeout: FIRST_OPEN_MS });
    await expect(palette(page).getByText(NO_RESULTS)).toHaveCount(0);

    await input.fill("zzzz");
    await expect(palette(page).getByText(NO_RESULTS)).toBeVisible();
    await expect(options).toHaveCount(0);

    await input.fill("green");
    await expect(options.first()).toBeVisible();
    await expect(palette(page).getByText(NO_RESULTS)).toHaveCount(0);
  });

  for (const home of ENGLISH_HOMES) {
    it(`${home}: searches in English, and Enter opens the English page`, async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto(home);
      await page.keyboard.press("Control+k");
      const dialog = page.getByRole("dialog", { name: ENGLISH_PALETTE });
      await expect(dialog).toBeVisible({ timeout: FIRST_OPEN_MS });
      const input = page.getByRole("combobox");

      await input.fill("green");
      await expect(
        dialog
          .getByRole("group", { name: "Programs" })
          .getByRole("option", { name: GREEN_BELT_PROGRAM })
      ).toBeVisible();

      await input.fill("zzzz");
      await expect(dialog.getByText("No results found.")).toBeVisible();

      await input.fill("strategic planning");
      const first = dialog.getByRole("option").first();
      await expect(first).toContainText("Strategic planning");
      await expect(first).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL("/en/consulting/strategic-planning");
      await expect(dialog).toBeHidden();
    });
  }

  it("is keyboard operable: arrows move, Enter goes, focus comes back", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await openWithKeys(page, "Control+k");
    const input = page.getByRole("combobox");

    await input.fill("belt");
    const options = palette(page).getByRole("option");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowUp");
    await expect(options.first()).toHaveAttribute("aria-selected", "true");

    // Acciones is the last group: up from the first row wraps to it.
    await input.fill("contactar");
    await page.keyboard.press("ArrowUp");
    await expect(
      palette(page).getByRole("option", { name: "Contactar" })
    ).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(CONTACTO);
    await expect(palette(page)).toBeHidden();
  });

  // Copiar correo exists only once PUBLIC_CONTACT gives the build an email
  // (CI's is made up), so each build runs the case it has.
  for (const email of PUBLIC_EMAIL ? [PUBLIC_EMAIL] : []) {
    it("copies the site's email", async ({ context, page }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.setViewportSize(DESKTOP);
      await page.goto("/");
      // On a slow preview the shortcut once came before the launcher was
      // listening: no palette chunk was ever fetched.
      await waitForHydration(page);
      await openWithKeys(page, "Control+k");
      await page.getByRole("combobox").fill("copiar");
      const copy = palette(page).getByRole("option", { name: COPY_EMAIL });
      await expect(copy).toContainText(email);
      await page.keyboard.press("Enter");
      // The row stays, its hint says so, and the email is on the clipboard.
      await expect(copy).toContainText("Correo copiado");
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
        email
      );
    });
  }
  for (const build of PUBLIC_EMAIL ? [] : ["without PUBLIC_CONTACT"]) {
    it(`offers no Copiar correo ${build}`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto("/");
      await openWithKeys(page, "Control+k");
      await page.getByRole("combobox").fill("copiar");
      await expect(palette(page).getByText(COPY_EMAIL)).toHaveCount(0);
    });
  }

  it("has no axe violations, open with results", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await openWithKeys(page, "Control+k");
    await page.getByRole("combobox").fill("green");
    await expect(palette(page).getByRole("option").first()).toBeVisible();
    // In Spanish, not cmdk's default "Suggestions" (axe passes either way).
    await expect(
      palette(page).getByRole("listbox", { name: "Resultados" })
    ).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });

  it("offers a retry when the index fails, and loads it on Enter", async ({
    page,
  }) => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = () => resolve();
    });
    let fetches = 0;
    // The first fetch fails; the retry's waits until the test lets it go.
    await page.route(INDEX_FILE, async (route) => {
      fetches += 1;
      if (fetches === 1) {
        await route.abort();
        return;
      }
      await held;
      await route.continue();
    });
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    await openWithKeys(page, "Control+k");
    const options = palette(page).getByRole("option");
    // Only the retry row: no empty message, which would read as no results.
    await expect(options).toHaveCount(1, { timeout: FIRST_OPEN_MS });
    await expect(options.first()).toContainText("Intentar de nuevo");
    await expect(palette(page).getByText(NO_RESULTS)).toHaveCount(0);

    await page.keyboard.press("Enter");
    await expect(palette(page).getByText(LOADING)).toBeVisible();
    await expect(options).toHaveCount(0);
    await expect(palette(page).getByText(NO_RESULTS)).toHaveCount(0);
    const height = await palette(page).evaluate((node) => node.clientHeight);

    release();
    await expect(options.first()).toBeVisible();
    await expect(palette(page).getByText(LOADING)).toHaveCount(0);
    expect(fetches).toBe(2);
    // The results took the skeleton's place: the palette never grew.
    expect(await palette(page).evaluate((node) => node.clientHeight)).toBe(
      height
    );
  });

  it("loads its code and the index on the first open, not with the page", async ({
    page,
  }) => {
    const requested: string[] = [];
    page.on("request", (request) => requested.push(request.url()));
    await page.setViewportSize(DESKTOP);
    await page.goto("/", { waitUntil: "load" });
    await expect(page.getByRole("banner")).toBeVisible();
    const fetched = (pattern: RegExp) =>
      requested.filter((url) => pattern.test(url));
    expect(fetched(PALETTE_CHUNK)).toEqual([]);
    expect(fetched(INDEX_FILE)).toEqual([]);

    await openWithKeys(page, "Control+k");
    await expect(palette(page).getByRole("option").first()).toBeVisible();
    expect(fetched(PALETTE_CHUNK)).toHaveLength(1);
    expect(fetched(INDEX_FILE)).toHaveLength(1);

    // Cached: a second open fetches nothing again.
    await page.keyboard.press("Escape");
    await openWithKeys(page, "Control+k");
    await expect(palette(page).getByRole("option").first()).toBeVisible();
    expect(fetched(INDEX_FILE)).toHaveLength(1);
  });
});

test.describe("/.well-known/search", () => {
  it("GET answers Search for Agents Markdown", async ({ request }) => {
    const response = await request.get(`${ENDPOINT}?q=black%20belt`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/markdown");
    expect(response.headers()["cache-control"]).toBe("public, max-age=300");
    const body = await response.text();
    expect(body.startsWith('# Search results for: "black belt"\n')).toBe(true);
    expect(body).toMatch(SECTION);
  });

  it("GET puts the twin first for every page title and program name typed without accents", async ({
    request,
  }) => {
    const firsts = await Promise.all(
      TYPED.map(async ({ query }) => {
        const response = await request.get(
          `${ENDPOINT}?q=${encodeURIComponent(query)}`
        );
        expect(response.status(), query).toBe(200);
        expect(response.headers()["content-type"], query).toContain(
          "text/markdown"
        );
        return [query, FIRST_SECTION.exec(await response.text())?.groups?.path];
      })
    );
    expect(firsts).toEqual(
      TYPED.map(({ path, query }) => [query, twinOf(path)])
    );
  });

  it("QUERY with a JSON body answers the same way", async ({ request }) => {
    const response = await request.fetch(ENDPOINT, {
      method: "QUERY",
      headers: { "content-type": "application/json" },
      data: JSON.stringify({ q: "calendario" }),
    });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/markdown");
    expect(await response.text()).toMatch(CALENDARIO_RESULTS);
  });

  it("a missing q is a Markdown 400", async ({ request }) => {
    const response = await request.get(ENDPOINT);
    expect(response.status()).toBe(400);
    expect(response.headers()["content-type"]).toContain("text/markdown");
    expect(await response.text()).toMatch(SEARCH_ERROR);
  });

  it("never lists /admin or /api", async ({ request }) => {
    const bodies = await Promise.all(
      ["admin", "api", "panel", "entrar"].map(async (q) =>
        (await request.get(`${ENDPOINT}?q=${encodeURIComponent(q)}`)).text()
      )
    );
    for (const body of bodies) {
      expect(body).not.toMatch(PRIVATE_SECTION);
    }
    const index = Index.parse(
      await (await request.get("/search/es.json")).json()
    );
    expect(index.docs.filter((doc) => PRIVATE_PATH.test(doc.path))).toEqual([]);
  });
});

test("every page's head names the search endpoint on this host", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const hrefs = await page
    .locator("header a[href^='/'], footer a[href^='/']")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const paths = [...new Set(hrefs)].flatMap((href) => (href ? [href] : []));
  expect(paths.length).toBeGreaterThanOrEqual(6);
  const pages = await Promise.all(
    paths.map(async (path) => ({
      path,
      html: await (await request.get(path)).text(),
    }))
  );
  for (const { path, html } of pages) {
    // An English page (the language switch's link) names the English index.
    const prefix = ENGLISH_PAGE.test(path) ? "/en" : "";
    const endpoint = `${builtOrigin()}${prefix}${ENDPOINT}`;
    for (const name of [
      "agent:instructions",
      "agent:method",
      "agent:documentation",
    ]) {
      expect(html, `${path} ${name}`).toContain(`<meta name="${name}"`);
    }
    expect(html, path).toContain(
      `<meta name="agent:endpoint" content="${endpoint}"/>`
    );
  }
});
