import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { upcomingCohorts } from "../src/content/cohort";
import { readContent } from "../src/content/read-content";
import { ENGLISH_PATHS } from "../src/i18n/url-patterns";
import { parseBuildEnv } from "../src/lib/build-env";
import { oldUrls } from "../src/lib/redirects";

// What this build was given (src/lib/build-env.ts) and the content it
// prerendered: the expectations follow the data, never a fixed date.
const env = parseBuildEnv(process.env);
const content = readContent();
const upcoming = upcomingCohorts(content.cohorts, new Date());

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHORTCODE = /\[\/?(?:fusion|fullwidth|one_|three_|tagline|person|fc)\w*/u;
const SITE_TITLE = /Lean Methods México/u;
const MAILTO = /^mailto:/u;
const HOME_URL = /\/$/u;
const NOT_FOUND = "Página no encontrada";
const NEXT_DATES = "Próximas fechas: contáctanos";
// The English-only 404s exist while English is off; with FEATURE_EN they
// are pages, so the list is empty.
const ENGLISH_OFF = env.FEATURE_EN ? [] : ["/en", "/en/training/green-belt"];
// The contact block renders only when the build had PUBLIC_CONTACT.
const CONTACT_PAGES = env.PUBLIC_CONTACT ? ["/contacto"] : [];

const SPECIAL = /[.*+?^${}()|[\]\\]/gu;

/** English UI strings that must never show on a Spanish page, as words. */
function englishOnly(): RegExp[] {
  const read = (locale: string): Record<string, string> =>
    JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));
  const es = read("es");
  return Object.entries(read("en"))
    .filter(([key, text]) => key !== "$schema" && text !== es[key])
    .map(([, text]) => text)
    .filter((text) => !text.includes("{") && text.length >= 6)
    .map(
      (text) =>
        // Whole words: "Program" must not match inside "Programa", nor
        // "Company" inside the Spanish copy's "In-Company".
        new RegExp(
          `(?<![\\p{L}\\p{N}-])${text.replace(SPECIAL, "\\$&")}(?![\\p{L}\\p{N}-])`,
          "u"
        )
    );
}
const ENGLISH = englishOnly();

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

for (const path of Object.keys(ENGLISH_PATHS)) {
  test(`${path} is prerendered Spanish with no axe violations`, async ({
    page,
  }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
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
  await expect(page.locator("#clientes ~ ul img[alt]").first()).toBeAttached();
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

test("every old WordPress URL answers 301 with its new page, in one hop", async ({
  request,
  baseURL,
}) => {
  const answers = await Promise.all(
    oldUrls().map(async ([from]) => {
      const response = await request.get(from, { maxRedirects: 0 });
      const location = new URL(
        response.headers().location ?? "",
        baseURL ?? "http://localhost"
      );
      return [from, response.status(), `${location.pathname}${location.hash}`];
    })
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
