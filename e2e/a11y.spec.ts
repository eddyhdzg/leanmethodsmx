import AxeBuilder from "@axe-core/playwright";
import type { Page, Route, TestInfo } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { ENGLISH_PATHS, englishPath } from "../src/i18n/url-patterns";
import { parseBuildEnv } from "../src/lib/build-env";

// M2's bar: axe finds nothing on any template, in light and in dark, at each
// project's viewport (Desktop Chrome, Pixel 7), nor in the states a visitor
// only reaches by using a page: the palette, the mobile menu, the lead form's
// errors and the sign-in page's answers; and none of them logs a console
// error. The other specs check what these pages do; this one is the
// accessibility matrix.

/** WCAG 2.0 to 2.2, A and AA, and best practices: axe DevTools' default run. */
const TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];
type Theme = "light" | "dark";
const THEMES: Theme[] = ["light", "dark"];

const NOT_FOUND = "/no-existe-esta-pagina";
const CONTACT = "/contacto";
const ENGLISH_CONTACT = "/en/contact";
const SIGN_IN = "/admin/entrar";
const SPANISH_PAGES = Object.keys(ENGLISH_PATHS);
/** With English on (FEATURE_EN, as the build reads it), its pages too. */
const ENGLISH_PAGES = parseBuildEnv(process.env).FEATURE_EN
  ? SPANISH_PAGES.flatMap((path) => englishPath(path) ?? [])
  : [];
/** Every public page, the 404 and the sign-in page. */
const PAGES = [...SPANISH_PAGES, ...ENGLISH_PAGES, NOT_FOUND, SIGN_IN];

const PALETTE = "Buscar en el sitio";
const INDEX_FILE = /\/search\/es\.json$/u;
const LOADING = "Cargando la búsqueda…";
const RETRY = "Intentar de nuevo";
/** Starts no word in the search index, nor any action's title. */
const NONSENSE = "xqzvw";
/** A first open fetches the dialog's chunk (and the palette, its index). */
const FIRST_OPEN_MS = 15_000;
/** The hamburger exists only below 1024 px. */
const PHONE = { width: 360, height: 740 };
const CONSENT = /Acepto el aviso/u;
const TOKEN = "abcdefghijklmnopqrstuvwxyzABCDEF";

const TURNSTILE = "https://challenges.cloudflare.com/";
// lead-form.spec.ts's stand-in: a token at render, a fresh one on reset.
const FAKE_TURNSTILE = `
  let widget;
  window.turnstile = {
    render(container, options) {
      widget = options;
      setTimeout(() => options.callback("e2e-token"), 0);
      return "e2e";
    },
    reset() {
      setTimeout(() => widget?.callback("e2e-token-again"), 0);
    },
    remove() {},
  };
`;

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;
type AxeNode = AxeResults["violations"][number]["nodes"][number];

/** Console errors and uncaught exceptions, per test. */
const consoleErrors = new WeakMap<Page, string[]>();
/**
 * The loads that fail on purpose, which Chrome logs as console errors: the
 * 404 page's own document, the lead form's send (answered 500 below) and the
 * palette's index in the state that aborts it.
 */
const EXPECTED_FAILURES = new Set([NOT_FOUND, "/api/lead", "/search/es.json"]);

function expectedFailure(url: string): boolean {
  return URL.canParse(url) && EXPECTED_FAILURES.has(new URL(url).pathname);
}

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  consoleErrors.set(page, errors);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !expectedFailure(message.location().url)
    ) {
      errors.push(message.text());
    }
  });
  // Previews ship Turnstile's test key: no third-party load, no challenge.
  await page.route(`${TURNSTILE}**`, (route: Route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_TURNSTILE })
  );
  // Every send fails, so no lead ever reaches a server; the failed send is
  // one of the states.
  await page.route("**/api/lead", (route: Route) =>
    route.fulfill({ status: 500, json: { ok: false, error: "unavailable" } })
  );
});

// Lighthouse counts console errors only inside best practices, where one
// failing audit still scores 0.96: this is what fails a page that logs one.
test.afterEach(({ page }) => {
  expect(consoleErrors.get(page) ?? [], "console errors").toEqual([]);
});

/** Loads `path` in `theme` and waits until React has hydrated it. */
async function load(page: Page, path: string, theme: Theme) {
  if (theme === "dark") {
    // The stored choice the head script applies before the first paint.
    await page.addInitScript(() => {
      localStorage.setItem("theme", "dark");
    });
  }
  const response = await page.goto(path);
  // TanStack deletes its bootstrap global once the page has hydrated.
  await page.waitForFunction(() => !("$_TSR" in window));
  return response;
}

function isDark(page: Page) {
  return page
    .locator("html")
    .evaluate((html) => html.classList.contains("dark"));
}

/** The prerendered send button waits for React (lead-form.tsx). */
async function formReady(page: Page, send = "Enviar") {
  await expect(page.getByRole("button", { name: send })).toBeEnabled();
}

/**
 * Waits out every animation that ends, such as a dialog's fade and zoom:
 * axe reads colors as drawn, and a dialog still fading in has less contrast
 * than it settles on.
 */
async function animationsDone(page: Page) {
  await page.evaluate(async () => {
    const ending = document
      .getAnimations()
      .filter(
        (animation) =>
          animation.effect?.getComputedTiming().endTime !==
          Number.POSITIVE_INFINITY
      );
    await Promise.allSettled(ending.map((animation) => animation.finished));
  });
}

async function scan(page: Page): Promise<AxeResults> {
  await animationsDone(page);
  return await new AxeBuilder({ page })
    .withTags(TAGS)
    // Cloudflare's widget is a cross-origin iframe this site does not author.
    .exclude("[data-turnstile]")
    .analyze();
}

function where(node: AxeNode) {
  return node.target.join(" ");
}

/**
 * Contrast axe could not decide (text over an image, or overlapped by
 * another element): noted on the test for a person to check, never a
 * failure.
 */
function noteUndecidedContrast(results: AxeResults, testInfo: TestInfo) {
  const nodes = results.incomplete
    .filter((result) => result.id === "color-contrast")
    .flatMap((result) => result.nodes);
  for (const node of nodes) {
    testInfo.annotations.push({
      type: "color-contrast incomplete",
      description: `${where(node)}: ${node.any.map((check) => check.message).join(" ")}`,
    });
  }
}

/**
 * Fails with `${id}: ${help} -> ${targets}`, a line per rule; the report
 * keeps each node's markup and axe's summary.
 */
async function expectNoViolations(results: AxeResults, testInfo: TestInfo) {
  const { violations } = results;
  if (violations.length > 0) {
    await testInfo.attach("axe violations", {
      body: JSON.stringify(
        violations.map(({ id, impact, nodes }) => ({
          id,
          impact,
          nodes: nodes.map(({ failureSummary, html, target }) => ({
            target,
            html,
            failureSummary,
          })),
        })),
        null,
        2
      ),
      contentType: "application/json",
    });
  }
  expect(
    violations.map(
      ({ help, id, nodes }) =>
        `${id}: ${help} -> ${nodes.map(where).join(", ")}`
    )
  ).toEqual([]);
}

function palette(page: Page) {
  return page.getByRole("dialog", { name: PALETTE });
}

/** Opens the palette from the header's button. */
async function openPalette(page: Page, theme: Theme) {
  await load(page, "/", theme);
  await page
    .getByRole("banner")
    .getByRole("button", { name: "Buscar" })
    .click();
  await expect(palette(page)).toBeVisible({ timeout: FIRST_OPEN_MS });
}

/** Opens the palette and types `query`. */
async function searchFor(page: Page, theme: Theme, query: string) {
  await openPalette(page, theme);
  await palette(page).getByRole("combobox").fill(query);
}

async function openContactForm(page: Page, theme: Theme) {
  await load(page, CONTACT, theme);
  await formReady(page);
}

async function fillRequired(page: Page) {
  await page.getByLabel("Nombre").fill("Ana López");
  await page.getByLabel("Correo electrónico").fill("ana@example.com");
  await page.getByLabel("Programa de interés").selectOption("green-belt");
  await page.getByRole("checkbox", { name: CONSENT }).check();
}

interface State {
  /** Gets the page there, in `theme`. */
  reach: (page: Page, theme: Theme) => Promise<void>;
  title: string;
}

const STATES: State[] = [
  {
    title: "the search palette with results",
    reach: async (page, theme) => {
      await searchFor(page, theme, "green");
      await expect(
        palette(page).getByRole("listbox", { name: "Resultados" })
      ).toBeVisible();
      await expect(palette(page).getByRole("option").first()).toBeVisible({
        timeout: FIRST_OPEN_MS,
      });
    },
  },
  {
    title: "the search palette with no results",
    reach: async (page, theme) => {
      await searchFor(page, theme, NONSENSE);
      await expect(
        palette(page).getByText("No encontramos resultados.")
      ).toBeVisible({ timeout: FIRST_OPEN_MS });
    },
  },
  {
    title: "the search palette after its index failed to load",
    reach: async (page, theme) => {
      await page.route(INDEX_FILE, (route) => route.abort());
      await openPalette(page, theme);
      await expect(
        palette(page).getByRole("option", { name: RETRY })
      ).toBeVisible({ timeout: FIRST_OPEN_MS });
    },
  },
  {
    title: "the search palette while its index loads",
    reach: async (page, theme) => {
      // Never answered, so the palette stays on its loading message.
      await page.route(INDEX_FILE, () => undefined);
      await openPalette(page, theme);
      await expect(palette(page).getByText(LOADING)).toBeVisible({
        timeout: FIRST_OPEN_MS,
      });
    },
  },
  {
    title: "the open mobile menu",
    reach: async (page, theme) => {
      await page.setViewportSize(PHONE);
      await load(page, "/", theme);
      await page.getByRole("button", { name: "Abrir menú" }).click();
      await expect(page.getByRole("dialog", { name: "Menú" })).toBeVisible({
        timeout: FIRST_OPEN_MS,
      });
    },
  },
  {
    title: "the lead form with field errors",
    reach: async (page, theme) => {
      await openContactForm(page, theme);
      await page.getByLabel("Correo electrónico").fill("ana@");
      await page.getByRole("button", { name: "Enviar" }).click();
      await expect(page.getByText("Escribe tu nombre.")).toBeVisible();
    },
  },
  {
    title: "the lead form after a failed send",
    reach: async (page, theme) => {
      await openContactForm(page, theme);
      await fillRequired(page);
      await page.getByRole("button", { name: "Enviar" }).click();
      await expect(page.getByRole("alert")).toContainText(
        "No pudimos enviar tu mensaje."
      );
    },
  },
  {
    title: "the sign-in page with a magic link",
    reach: async (page, theme) => {
      await load(page, `${SIGN_IN}?token=${TOKEN}`, theme);
      await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    },
  },
  {
    title: "the sign-in page after a failed link",
    reach: async (page, theme) => {
      await load(page, `${SIGN_IN}?error=INVALID_TOKEN`, theme);
      await expect(page.getByRole("alert")).toBeVisible();
    },
  },
];

for (const theme of THEMES) {
  for (const path of PAGES) {
    test(`${path} has no axe violations in ${theme}`, async ({
      page,
    }, testInfo) => {
      const response = await load(page, path, theme);
      expect(response?.status()).toBe(path === NOT_FOUND ? 404 : 200);
      // goto follows redirects: a 200 from another page is not this one.
      await expect(page).toHaveURL(path);
      expect(await isDark(page)).toBe(theme === "dark");
      if (path === CONTACT) {
        await formReady(page);
      }
      if (path === ENGLISH_CONTACT) {
        await formReady(page, "Send");
      }
      const results = await scan(page);
      noteUndecidedContrast(results, testInfo);
      await expectNoViolations(results, testInfo);
    });
  }

  for (const state of STATES) {
    test(`${state.title} has no axe violations in ${theme}`, async ({
      page,
    }, testInfo) => {
      await state.reach(page, theme);
      expect(await isDark(page)).toBe(theme === "dark");
      const results = await scan(page);
      noteUndecidedContrast(results, testInfo);
      await expectNoViolations(results, testInfo);
    });
  }
}
