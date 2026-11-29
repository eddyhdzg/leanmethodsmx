import AxeBuilder from "@axe-core/playwright";
import type { Page, Response } from "@playwright/test";
import { expect, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SIGN_IN = /\/admin\/entrar$/u;
// Strings only the admin chunks carry.
const ADMIN_ONLY = ["Revisa tu correo", "QueryClient", "Enviarme el enlace"];

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

test("signed out, /admin goes to the sign-in page", async ({ page }) => {
  const response = await page.goto("/admin");
  expect(response?.status()).toBe(200);
  expect(response?.request().redirectedFrom()?.url()).toContain("/admin");
  await expect(page).toHaveURL(SIGN_IN);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow"
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Entrar al panel"
  );
  await expect(page.getByLabel("Correo electrónico")).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
});

test("opening a magic link signs no one in until Entrar", async ({ page }) => {
  await page.goto("/admin/entrar?token=abcdefghijklmnopqrstuvwxyzABCDEF");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.filter((c) => c.name.includes("session_token"))).toEqual([]);
  expect(await axeViolations(page)).toEqual([]);
});

// The redeem refuses a foreign or `null` Origin, and a `no-referrer` page
// makes the browser send `null`: every real sign-in would fail.
test("Entrar posts the token with this page's own Origin", async ({
  page,
  baseURL,
}) => {
  await page.goto("/admin/entrar?token=abcdefghijklmnopqrstuvwxyzABCDEF");
  const posted = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      request.url().endsWith("/api/auth/magic-link/verify")
  );
  await page.getByRole("button", { name: "Entrar" }).click();
  const origin = await (await posted).headerValue("origin");
  expect(origin).toBe(new URL(baseURL ?? "http://localhost").origin);
});

test("a GET on the verify endpoint never redeems", async ({ request }) => {
  const response = await request.get(
    "/api/auth/magic-link/verify?token=abcdefghijklmnopqrstuvwxyzABCDEF"
  );
  expect(response.status()).toBe(405);
});

test("the pageview beacon always answers 204", async ({ request }) => {
  const response = await request.post("/api/pv", { data: "not json" });
  expect(response.status()).toBe(204);
});

test("public pages load no admin code", async ({ page }) => {
  const scripts: Response[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") {
      scripts.push(response);
    }
  });
  // Every module script the page imports has loaded by `load`. Bodies are
  // read only then, so none is still being read when the test ends.
  await page.goto("/", { waitUntil: "load" });
  const bodies = await Promise.all(scripts.map((script) => script.text()));
  expect(bodies.length).toBeGreaterThan(0);
  for (const marker of ADMIN_ONLY) {
    expect(
      bodies.some((body) => body.includes(marker)),
      marker
    ).toBe(false);
  }
});
