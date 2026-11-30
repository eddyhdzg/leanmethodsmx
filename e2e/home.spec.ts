import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { parseBuildEnv } from "../src/lib/build-env";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SITE_TITLE = /Lean Methods México/u;
const NOT_FOUND_TITLE = "Página no encontrada | Lean Methods México";
const NOT_FOUND_BODY = "La página que buscas no existe o cambió de dirección.";

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

test("home renders in Spanish with the logo", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
  await expect(
    page.getByRole("banner").getByRole("img", { name: "Lean Methods México" })
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveTitle(SITE_TITLE);
});

test("home has no axe violations", async ({ page }) => {
  await page.goto("/");
  expect(await axeViolations(page)).toEqual([]);
});

test("an unknown path is a Spanish 404 with no axe violations", async ({
  page,
}) => {
  const response = await page.goto("/no-existe-esta-pagina");
  expect(response?.status()).toBe(404);
  await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Página no encontrada"
  );
  expect(await axeViolations(page)).toEqual([]);
});

test("the 404 has its own title and description, served and hydrated", async ({
  page,
  request,
}) => {
  // Served: what crawlers and Lighthouse read, before any script runs.
  const html = await (await request.get("/no-existe-esta-pagina")).text();
  expect(html).toContain(`<title>${NOT_FOUND_TITLE}</title>`);
  expect(html).toContain(
    `<meta name="description" content="${NOT_FOUND_BODY}"/>`
  );
  await page.goto("/no-existe-esta-pagina");
  // TanStack deletes its bootstrap global once the page has hydrated.
  await page.waitForFunction(() => !("$_TSR" in window));
  await expect(page).toHaveTitle(NOT_FOUND_TITLE);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    NOT_FOUND_BODY
  );
  // Back home, the home's own title replaces it.
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await expect(page).not.toHaveTitle(NOT_FOUND_TITLE);
  await expect(page).toHaveTitle(SITE_TITLE);
});

test("English stays off until FEATURE_EN", async ({ request }) => {
  const response = await request.get("/en");
  // Read the flag as the build does (src/lib/build-env.ts).
  const english = parseBuildEnv(process.env).FEATURE_EN;
  expect(response.status()).toBe(english ? 200 : 404);
});

test("no request leaves the origin", async ({ page, baseURL }) => {
  const { origin } = new URL(baseURL ?? "http://localhost");
  const thirdParty: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== origin) {
      thirdParty.push(request.url());
    }
  });
  await page.goto("/", { waitUntil: "load" });
  // Every font the page uses has loaded (or failed) by now.
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  expect(thirdParty).toEqual([]);
});
