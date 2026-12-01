import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { APIRequestContext, APIResponse, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { upcomingCohorts } from "../src/content/cohort";
import { readContent } from "../src/content/read-content";
import { ENGLISH_PATHS, englishPath } from "../src/i18n/url-patterns";
import { parseBuildEnv, siteFor } from "../src/lib/build-env";
import { oldUrls } from "../src/lib/redirects";
import { OLD_URLS } from "../test/old-wordpress-urls";

// What this build was given (src/lib/build-env.ts) and the content it
// prerendered: the expectations follow the data, never a fixed date.
const env = parseBuildEnv(process.env);
const site = siteFor(env);
const content = readContent();
const upcoming = upcomingCohorts(content.cohorts, new Date());

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHORTCODE = /\[\/?(?:fusion|fullwidth|one_|three_|tagline|person|fc)\w*/u;
const SITE_TITLE = /Lean Methods México/u;
const MAILTO = /^mailto:/u;
const HOME_URL = /\/$/u;
const HASH = /#.*$/u;
const NOT_FOUND = "Página no encontrada";
const NEXT_DATES = "Próximas fechas: contáctanos";
// The English-only 404s exist while English is off; with FEATURE_EN they
// are pages, so the list is empty.
const ENGLISH_OFF = env.FEATURE_EN ? [] : ["/en", "/en/training/green-belt"];
// The contact block renders only when the build had PUBLIC_CONTACT.
const CONTACT_PAGES = env.PUBLIC_CONTACT ? ["/contacto"] : [];

const SPECIAL = /[.*+?^${}()|[\]\\]/gu;
const LANGUAGE_SWITCH = /^language_switch/u;

const read = (locale: string): Record<string, string> =>
  JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));

/** `text` as a whole word or phrase: "Program" never inside "Programa". */
function word(text: string): RegExp {
  // Nor "Company" inside the Spanish copy's "In-Company".
  return new RegExp(
    `(?<![\\p{L}\\p{N}-])${text.replace(SPECIAL, "\\$&")}(?![\\p{L}\\p{N}-])`,
    "u"
  );
}

/**
 * The UI strings of `locale` that the other catalog words differently, as
 * words: none may show on a page in the other language. The switch names
 * the other language by design ("English" on a Spanish page).
 */
function onlyIn(locale: "es" | "en"): RegExp[] {
  const other = read(locale === "es" ? "en" : "es");
  return Object.entries(read(locale))
    .filter(
      ([key, text]) =>
        key !== "$schema" && !LANGUAGE_SWITCH.test(key) && text !== other[key]
    )
    .map(([, text]) => text)
    .filter((text) => !text.includes("{") && text.length >= 6)
    .map(word);
}
const ENGLISH = onlyIn("en");
/**
 * The Spanish UI strings, the words of the MX table and figures and the
 * Spanish program name brief 11 names, and Spanish punctuation: none may
 * show on an English page. Proper nouns (Lean Methods México, Tecnológico
 * de Monterrey, Hoshin Kanri) are no Spanish UI words.
 */
const SPANISH = [
  ...onlyIn("es"),
  ...[
    "Quiénes somos",
    "Entrenamiento",
    "Aviso de privacidad",
    "Próximas fechas",
    "Contáctanos",
    "Básico",
    "Avanzado",
    "Definición",
    "Medición",
    "Ejecutivos",
    "Upgrade a Black Belt",
  ].map(word),
  /[¿¡]/u,
];

/** What a visitor reads: the body's text, its scripts left out. */
async function visibleText(page: Page): Promise<string> {
  return await page.locator("body").evaluate((body) => {
    const copy = body.cloneNode(true);
    if (!(copy instanceof HTMLElement)) {
      return "";
    }
    for (const node of copy.querySelectorAll("script, style")) {
      node.remove();
    }
    return copy.textContent ?? "";
  });
}

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

/**
 * Where a response's Location sends a browser on this site: path, query and
 * hash. A Location on another origin comes back whole, so it never equals a
 * path; no Location (or an empty one) is `null`.
 */
function locationOf(response: APIResponse): string | null {
  const header = response.headers().location;
  if (!header) {
    return null;
  }
  const here = new URL(response.url());
  const there = new URL(header, here);
  return there.origin === here.origin
    ? `${there.pathname}${there.search}${there.hash}`
    : header;
}

/** A GET that follows no redirect: the path, its status and its Location. */
async function answerOf(
  request: APIRequestContext,
  path: string
): Promise<[string, number, string | null]> {
  const response = await request.get(path, { maxRedirects: 0 });
  return [path, response.status(), locationOf(response)];
}

/** Each page's Spanish path and its English URL, with English on. */
const ENGLISH_PAIRS = env.FEATURE_EN
  ? Object.keys(ENGLISH_PATHS).flatMap((spanish): [string, string][] => {
      const english = englishPath(spanish);
      return english ? [[spanish, english]] : [];
    })
  : [];

for (const [spanish, path] of ENGLISH_PAIRS) {
  test(`${path} is prerendered English with no axe violations, no Spanish word`, async ({
    page,
  }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    // Its alternates: itself in English, the Spanish page as es-MX and as
    // x-default.
    const alternate = (hreflang: string) =>
      page.locator(`link[rel="alternate"][hreflang="${hreflang}"]`);
    await expect(alternate("en")).toHaveAttribute("href", `${site.url}${path}`);
    await expect(alternate("es-MX")).toHaveAttribute(
      "href",
      `${site.url}${spanish}`
    );
    await expect(alternate("x-default")).toHaveAttribute(
      "href",
      `${site.url}${spanish}`
    );
    // The text is English too: never the Spanish page's, marked es-MX.
    await expect(page.locator('[lang="es-MX"]')).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(SITE_TITLE);
    const text = await visibleText(page);
    expect(text).not.toMatch(SHORTCODE);
    expect(SPANISH.filter((phrase) => phrase.test(text)).map(String)).toEqual(
      []
    );
    expect(await axeViolations(page)).toEqual([]);
  });
}

for (const path of Object.keys(ENGLISH_PATHS)) {
  test(`${path} is prerendered Spanish with no axe violations`, async ({
    page,
  }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    // goto follows redirects: a 200 from a login prompt is not this page.
    await expect(page).toHaveURL(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page).toHaveTitle(SITE_TITLE);
    const text = await visibleText(page);
    expect(text).not.toMatch(SHORTCODE);
    expect(ENGLISH.filter((phrase) => phrase.test(text)).map(String)).toEqual(
      []
    );
    expect(await axeViolations(page)).toEqual([]);
  });
}

test("the calendar lists the upcoming cohorts, or asks to get in touch", async ({
  page,
}) => {
  await page.goto("/entrenamiento/calendario");
  await expect(
    page.locator('a[href="/contacto"]', { hasText: NEXT_DATES })
  ).toHaveCount(upcoming.length === 0 ? 1 : 0);
});

for (const program of content.programs) {
  const dated = upcoming.some((cohort) => cohort.program === program.slug);
  test(`${program.name} shows its dates or the call to action`, async ({
    page,
  }) => {
    await page.goto(`/entrenamiento/${program.slug}`);
    await expect(
      page.locator('a[href="/contacto"]', { hasText: NEXT_DATES })
    ).toHaveCount(dated ? 0 : 1);
  });
}

test("testimonials render only when approved rows exist", async ({ page }) => {
  const approved = content.testimonials.length > 0 ? 1 : 0;
  await page.goto("/quienes-somos");
  await expect(page.locator("#casos-de-exito")).toHaveCount(approved);
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Ver todos los casos de éxito" })
  ).toHaveCount(approved);
});

test("/quienes-somos has the director's letter, the figures and the logos", async ({
  page,
}) => {
  await page.goto("/quienes-somos");
  await expect(page.locator("#mensaje-del-director")).toBeVisible();
  await expect(page.getByText("Lean Methods Group").first()).toBeVisible();
  await expect(page.getByText("1,500+")).toBeVisible();
  await expect(page.getByText("300+")).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: "Algunos de nuestros clientes" })
      .getByRole("img")
      .first()
  ).toBeAttached();
});

for (const path of CONTACT_PAGES) {
  test(`${path} links the email, phone and WhatsApp from PUBLIC_CONTACT`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(
      page.locator("main address a").filter({ hasText: "@" })
    ).toHaveAttribute("href", MAILTO);
    await expect(page.locator('main address a[href^="tel:+"]')).toHaveCount(1);
    await expect(
      page.locator('main address a[href^="https://wa.me/"]')
    ).toHaveCount(1);
  });
}

test("every old WordPress URL lands on the page the hand-written table names, in one hop", async ({
  request,
}) => {
  const answers = await Promise.all(
    OLD_URLS.map(([from]) => answerOf(request, from))
  );
  // A 301 to the table's page, or the page itself: the home page, and
  // /entrenamiento and /quienes-somos without their slash.
  expect(answers).toEqual(
    OLD_URLS.map(([from, to]) => [from, to === null ? 200 : 301, to])
  );
  // One hop: the page a 301 names answers 200 itself, no second redirect.
  const targets = [
    ...new Set(
      OLD_URLS.flatMap(([, to]) => (to === null ? [] : [to.replace(HASH, "")]))
    ),
  ];
  const landings = await Promise.all(
    targets.map((target) => answerOf(request, target))
  );
  expect(landings).toEqual(targets.map((target) => [target, 200, null]));
});

test("every URL in the redirect map answers 301 with its page on this site", async ({
  request,
}) => {
  const answers = await Promise.all(
    oldUrls().map(([from]) => answerOf(request, from))
  );
  expect(answers).toEqual(oldUrls().map(([from, to]) => [from, 301, to]));
});

test("the home page still answers 200 with any other query", async ({
  request,
}) => {
  const response = await request.get("/?utm_source=prueba", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(200);
});

for (const path of ENGLISH_OFF) {
  test(`${path} stays a Spanish 404 after hydration, and its home link works`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    // TanStack deletes its bootstrap global once the page has hydrated.
    await page.waitForFunction(() => !("$_TSR" in window));
    await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NOT_FOUND);
    const home = page.getByRole("link", { name: "Volver al inicio" });
    await expect(home).toHaveAttribute("href", "/");
    await home.click();
    await expect(page).toHaveURL(HOME_URL);
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
      NOT_FOUND
    );
    // Chromium logs the 404 response itself; nothing else may fail.
    expect(errors.filter((text) => !text.includes("404"))).toEqual([]);
  });
}
