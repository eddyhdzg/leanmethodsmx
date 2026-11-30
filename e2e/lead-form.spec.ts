import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";
import { expect, test } from "@playwright/test";

// The lead form on /contacto, and on a program page for when its code loads.
// Every send is answered by page.route, so no run (local, CI or against a
// PR preview) ever stores a lead or sends an email. Turnstile is a stand-in
// too: a real widget may challenge an automated browser, and the endpoint
// is mocked anyway.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TURNSTILE = "https://challenges.cloudflare.com/";
const SUCCESS = "Gracias, te contactaremos pronto.";
const VERIFY_FAILED =
  "No pudimos verificar que eres una persona. Intenta de nuevo.";
const CONSENT = /Acepto el aviso/u;
const LEAD_FORM_CHUNK = /\/assets\/lead-form-[\w-]+\.js$/u;
const PHONE = { width: 360, height: 740 };
/** How far ahead of the viewport the form's code starts loading (lazy-lead-form.tsx). */
const NEAR_PX = 600;

// Hands out a token at render and a fresh one on every reset, like the real
// widget does once a challenge passes.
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

test.beforeEach(async ({ page }) => {
  await page.route(`${TURNSTILE}**`, (route: Route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_TURNSTILE })
  );
});

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(WCAG)
    // Cloudflare's widget is a cross-origin iframe this site does not author.
    .exclude("[data-turnstile]")
    .analyze();
  return results.violations.map((v) => `${v.id}: ${v.help}`);
}

/** Answers POST /api/lead with each status in turn; keeps what was sent. */
async function answerLeads(page: Page, statuses: number[]) {
  const bodies: unknown[] = [];
  let call = 0;
  await page.route("**/api/lead", async (route: Route) => {
    bodies.push(route.request().postDataJSON());
    const status = statuses[Math.min(call, statuses.length - 1)] ?? 200;
    call += 1;
    await route.fulfill({
      status,
      json: status === 200 ? { ok: true } : { ok: false, error: "unavailable" },
    });
  });
  return bodies;
}

async function fillRequired(page: Page) {
  await page.getByLabel("Nombre").fill("Ana López");
  await page.getByLabel("Correo electrónico").fill("ana@example.com");
  await page.getByLabel("Programa de interés").selectOption("green-belt");
  await page.getByRole("checkbox", { name: CONSENT }).check();
}

test("the form labels every field in Spanish", async ({ page }) => {
  const response = await page.goto("/contacto");
  expect(response?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "es-MX");
  const labels = [
    "Nombre",
    "Correo electrónico",
    "Teléfono (opcional)",
    "Empresa (opcional)",
    "Puesto (opcional)",
    "Ciudad (opcional)",
    "Programa de interés",
    "Mensaje (opcional)",
  ];
  await Promise.all(
    labels.map((label) =>
      expect(page.getByLabel(label, { exact: true })).toBeVisible()
    )
  );
  await expect(
    // The form's own link; the footer links the notice too.
    page.locator("form").getByRole("link", { name: "aviso de privacidad" })
  ).toHaveAttribute("href", "/aviso-de-privacidad");
  // The honeypot is not in the accessibility tree.
  await expect(
    page.getByRole("textbox", { name: "Deja este campo vacío" })
  ).toHaveCount(0);
});

test("field errors are Spanish, beside each field, and focus the first", async ({
  page,
}) => {
  const bodies = await answerLeads(page, [200]);
  await page.goto("/contacto");
  await page.getByLabel("Correo electrónico").fill("ana@");
  await page.getByRole("button", { name: "Enviar" }).click();

  await expect(page.getByLabel("Nombre")).toBeFocused();
  await expect(page.getByLabel("Nombre")).toHaveAttribute(
    "aria-invalid",
    "true"
  );
  await expect(page.getByText("Escribe tu nombre.")).toBeVisible();
  await expect(
    page.getByText("Escribe un correo válido, por ejemplo nombre@empresa.com.")
  ).toBeVisible();
  await expect(page.getByText("Selecciona un programa.")).toBeVisible();
  await expect(
    page.getByText(
      "Para contactarte necesitamos que aceptes el aviso de privacidad."
    )
  ).toBeVisible();
  expect(bodies).toEqual([]);
  expect(await axeViolations(page)).toEqual([]);
});

test("the form works from the keyboard alone", async ({ page }) => {
  const bodies = await answerLeads(page, [200]);
  await page.goto("/contacto");
  // The prerendered button waits for React, so Enter never posts natively.
  await expect(page.getByRole("button", { name: "Enviar" })).toBeEnabled();
  await page.getByLabel("Nombre").focus();
  await page.keyboard.type("Ana López");
  await page.keyboard.press("Tab");
  await page.keyboard.type("ana@example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("+52 81 5555 0100");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Acme");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Gerente");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Monterrey");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Programa de interés")).toBeFocused();
  // Type-ahead on the focused select.
  await page.keyboard.type("Black");
  await expect(page.getByLabel("Programa de interés")).toHaveValue(
    "black-belt"
  );
  await page.keyboard.press("Tab");
  await page.keyboard.type("Hola, somos 12 personas.");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: CONSENT })).toBeFocused();
  await page.keyboard.press("Space");
  await page.getByLabel("Ciudad").press("Enter");

  await expect(page.getByRole("status")).toHaveText(SUCCESS);
  await expect(page.getByRole("status")).toBeFocused();
  expect(bodies).toEqual([
    expect.objectContaining({
      name: "Ana López",
      email: "ana@example.com",
      phone: "+52 81 5555 0100",
      company: "Acme",
      role: "Gerente",
      city: "Monterrey",
      program: "black-belt",
      message: "Hola, somos 12 personas.",
      consent: true,
      website: "",
      page: "/contacto",
      locale: "es",
    }),
  ]);
});

test("a failed send shows an inline error and retries without a reload", async ({
  page,
}) => {
  const bodies = await answerLeads(page, [500, 200]);
  await page.goto("/contacto");
  const navigations: string[] = [];
  page.on("framenavigated", (frame) => navigations.push(frame.url()));
  await fillRequired(page);
  await page.getByRole("button", { name: "Enviar" }).click();

  await expect(page.getByRole("alert")).toContainText(
    "No pudimos enviar tu mensaje."
  );
  await page.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(page.getByRole("status")).toHaveText(SUCCESS);
  expect(bodies).toHaveLength(2);
  expect(navigations).toEqual([]);
});

test("a refused verification (403) says so in Spanish and offers a retry", async ({
  page,
}) => {
  const bodies = await answerLeads(page, [403]);
  await page.goto("/contacto");
  await fillRequired(page);
  await page.getByRole("button", { name: "Enviar" }).click();

  const alert = page.getByRole("alert");
  await expect(alert).toContainText(VERIFY_FAILED);
  await expect(
    alert.getByRole("button", { name: "Intentar de nuevo" })
  ).toBeVisible();
  expect(bodies).toHaveLength(1);
  expect(await axeViolations(page)).toEqual([]);
});

test("the contact page has no axe violations", async ({ page }) => {
  await page.goto("/contacto");
  // Hydrated: the send button is on.
  await expect(page.getByRole("button", { name: "Enviar" })).toBeEnabled();
  expect(await axeViolations(page)).toEqual([]);
});

test("Turnstile loads only on a page with the form", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(TURNSTILE)) {
      requests.push(request.url());
    }
  });
  await page.goto("/", { waitUntil: "load" });
  expect(requests).toEqual([]);
  await page.goto("/contacto", { waitUntil: "load" });
  // A build without VITE_TURNSTILE_SITE_KEY renders no widget at all.
  const turnstile = page.locator("[data-turnstile]");
  const widget = (await turnstile.count()) > 0;
  // The widget loads as it nears the screen (use-turnstile.ts), and on
  // /contacto it sits under the photo hero: scroll toward it, as a visitor
  // does. Nothing to scroll to without a widget.
  await turnstile.evaluateAll((nodes) => nodes.at(0)?.scrollIntoView());
  await expect.poll(() => requests.length > 0).toBe(widget);
});

test("a program page fetches the form's code as the form nears, not with the page", async ({
  page,
}) => {
  const scripts: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "script") {
      scripts.push(request.url());
    }
  });
  const leadChunks = () => scripts.filter((url) => LEAD_FORM_CHUNK.test(url));
  await page.setViewportSize(PHONE);
  await page.goto("/entrenamiento/green-belt");
  // Hydrated (TanStack deletes its bootstrap global then): a chunk the page
  // fetches on its own has been asked for by now.
  await page.waitForFunction(() => !("$_TSR" in window));
  const form = page.locator('form[action="/api/lead"]');
  // Out of range at first: below the first screen and the margin before it.
  const box = await form.boundingBox();
  expect(box?.y).toBeGreaterThan(PHONE.height + NEAR_PX);
  expect(leadChunks()).toEqual([]);
  // Typed into while still the prerendered HTML (filling scrolls it into
  // range): hydrating keeps that very node, and the text in it.
  await form.evaluate((node) => node.setAttribute("data-prerendered", ""));
  const name = page.getByLabel("Nombre");
  await name.fill("Ana López");
  await expect(page.getByRole("button", { name: "Enviar" })).toBeEnabled();
  await expect(page.locator("form[data-prerendered]")).toHaveCount(1);
  await expect(name).toHaveValue("Ana López");
  expect(leadChunks()).toHaveLength(1);
});
