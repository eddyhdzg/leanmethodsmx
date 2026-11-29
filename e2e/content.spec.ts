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
const PAGES = Object.keys(ENGLISH_PATHS);

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SHORTCODE = /\[\/?(?:fusion|fullwidth|one_|three_|tagline|person|fc)\w*/u;
const SITE_TITLE = /Lean Methods México/u;
const NOT_FOUND = "Página no encontrada";

/** English UI strings that must never show on a Spanish page. */
function englishOnly(): string[] {
  const read = (locale: string): Record<string, string> =>
    JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));
  const es = read("es");
  return Object.entries(read("en"))
    .filter(([key, text]) => key !== "$schema" && text !== es[key])
    .map(([, text]) => text)
    .filter((text) => !text.includes("{") && text.length >= 6);
}

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

test.describe("the Spanish pages", () => {
  const english = englishOnly();

  for (const path of PAGES) {
    test(`${path} is prerendered Spanish with no axe violations`, async ({
      page,
    }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page).toHaveTitle(SITE_TITLE);
      const text = await page.locator("body").innerText();
      expect(text).not.toMatch(SHORTCODE);
      expect(english.filter((phrase) => text.includes(phrase))).toEqual([]);
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

test.describe("dates, testimonials and the about page", () => {
  test("the calendar lists the upcoming cohorts, or asks to get in touch", async ({
    page,
  }) => {
    await page.goto("/entrenamiento/calendario");
    const cta = page.getByRole("link", { name: "Próximas fechas: contáctanos" });
    if (upcoming.length === 0) {
      await expect(cta).toHaveAttribute("href", "/contacto");
    } else {
      await expect(cta).toHaveCount(0);
    }
  });

  test("each program page shows its dates or the call to action", async ({
    page,
  }) => {
    for (const program of content.programs) {
      await page.goto(`/entrenamiento/${program.slug}`);
      const cta = page.getByRole("link", {
        name: "Próximas fechas: contáctanos",
      });
      const dated = upcoming.some((cohort) => cohort.program === program.slug);
      await expect(cta).toHaveCount(dated ? 0 : 1);
    }
  });

  test("testimonials render only when approved rows exist", async ({
    page,
  }) => {
    await page.goto("/quienes-somos");
    await expect(page.locator("#casos-de-exito")).toHaveCount(
      content.testimonials.length > 0 ? 1 : 0
    );
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "Ver todos los casos de éxito" })
    ).toHaveCount(content.testimonials.length > 0 ? 1 : 0);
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
      page.locator("#clientes ~ ul img[alt]").first()
    ).toBeAttached();
  });

  test("/contacto shows the contact block when PUBLIC_CONTACT is set", async ({
    page,
  }) => {
    test.skip(env.PUBLIC_CONTACT === null, "PUBLIC_CONTACT is not set");
    await page.goto("/contacto");
    const links = page.locator("address a");
    await expect(links.filter({ hasText: "@" })).toHaveAttribute(
      "href",
      /^mailto:/u
    );
    await expect(page.locator('address a[href^="tel:+"]')).toHaveCount(1);
    await expect(
      page.locator('address a[href^="https://wa.me/"]')
    ).toHaveCount(1);
  });
});

test.describe("old WordPress URLs", () => {
  test("each answer 301 with the new page, in one hop", async ({
    request,
    baseURL,
  }) => {
    for (const [from, to] of oldUrls()) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(301);
      const location = new URL(
        response.headers().location ?? "",
        baseURL ?? "http://localhost"
      );
      expect(`${location.pathname}${location.hash}`, from).toBe(to);
    }
  });

  test("the home page still answers 200 with any other query", async ({
    request,
  }) => {
    const response = await request.get("/?utm_source=prueba", {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
  });
});

test.describe("English while FEATURE_EN is off", () => {
  test.skip(env.FEATURE_EN, "English is on in this build");

  for (const path of ["/en", "/en/training/green-belt"]) {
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
      const response = await page.goto(path, { waitUntil: "networkidle" });
      expect(response?.status()).toBe(404);
      // Hydrated by now: the page must not have switched to English.
      await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        NOT_FOUND
      );
      const home = page.getByRole("link", { name: "Volver al inicio" });
      await expect(home).toHaveAttribute("href", "/");
      await home.click();
      await expect(page).toHaveURL(/\/$/u);
      await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
        NOT_FOUND
      );
      // The 404 response itself logs one console error in Chromium.
      expect(errors.filter((text) => !text.includes("404"))).toEqual([]);
    });
  }
});
