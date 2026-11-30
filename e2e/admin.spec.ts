import AxeBuilder from "@axe-core/playwright";
import type { Page, Response } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { ENGLISH_PATHS } from "../src/i18n/url-patterns";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const SIGN_IN = /\/admin\/entrar$/u;
// Strings only the admin chunks carry.
const ADMIN_ONLY = ["Revisa tu correo", "QueryClient", "Enviarme el enlace"];
// Better Auth's session cookie: `__Secure-better-auth.session_token` on a
// deployed Worker, `better-auth.session_token` on `pnpm dev`; its other
// cookies share the prefix. The beacon's pv_vid and pv_owner are analytics.
const AUTH_COOKIE = /better-auth|session_token/iu;
// A public page's own answer sets no cookie and asks for no credentials.
const LOGIN_HEADERS = new Set(["set-cookie", "www-authenticate"]);
// No page owns this path, and its 404 is as public as the pages.
const MISSING = "/no-existe-esta-pagina";
const PUBLIC_PATHS = [...Object.keys(ENGLISH_PATHS), MISSING];

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

/** The names of the cookies a response sets. */
async function cookiesSet(response: Response): Promise<string[]> {
  const headers = await response.headerValues("set-cookie");
  return headers.map((header) => header.split("=", 1)[0]?.trim() ?? "");
}

function isAuthCookie(name: string): boolean {
  return AUTH_COOKIE.test(name);
}

function isScript(response: Response): boolean {
  return response.request().resourceType() === "script";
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

for (const path of PUBLIC_PATHS) {
  const status = path === MISSING ? 404 : 200;

  test(`${path} never asks for a login, sets no auth cookie and loads no admin code`, async ({
    page,
    request,
  }) => {
    const answer = await request.get(path, { maxRedirects: 0 });
    expect(answer.status()).toBe(status);
    expect(
      answer
        .headersArray()
        .filter(({ name }) => LOGIN_HEADERS.has(name.toLowerCase()))
    ).toEqual([]);

    const responses: Response[] = [];
    page.on("response", (response) => responses.push(response));
    const pageview = page.waitForRequest(
      (sent) =>
        sent.method() === "POST" && new URL(sent.url()).pathname === "/api/pv"
    );
    // Every module script the page imports has loaded by `load`. Bodies are
    // read only then, so none is still being read when the test ends.
    await page.goto(path, { waitUntil: "load" });
    const scripts = responses.filter(isScript);
    const bodies = await Promise.all(scripts.map((script) => script.text()));
    expect(bodies.length).toBeGreaterThan(0);
    expect(
      ADMIN_ONLY.filter((marker) =>
        bodies.some((body) => body.includes(marker))
      )
    ).toEqual([]);

    // The beacon fires once the page has hydrated, so a client redirect or a
    // sign-in form would show by now. Its row is what /admin's cards count.
    const beacon = await pageview;
    expect((await beacon.response())?.status()).toBe(204);
    expect(JSON.parse(beacon.postData() ?? "null")).toMatchObject({ path });
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(
      page.getByRole("heading", { name: "Entrar al panel" })
    ).toHaveCount(0);
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await expect(page.locator('form[action*="/api/auth"]')).toHaveCount(0);

    // Every answer of the load, the beacon's included, then the jar. A
    // challenge on any of them could open the browser's own login dialog.
    const set = await Promise.all(responses.map(cookiesSet));
    expect(set.flat().filter(isAuthCookie)).toEqual([]);
    const challenges = await Promise.all(
      responses.map((response) => response.headerValues("www-authenticate"))
    );
    expect(challenges.flat()).toEqual([]);
    const jar = await page.context().cookies();
    expect(jar.map(({ name }) => name).filter(isAuthCookie)).toEqual([]);
  });
}
