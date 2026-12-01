import type { Locator, Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import {
  firstLink,
  outline,
  paragraphs,
  plainText,
} from "../src/content/markdown";
import { readContent } from "../src/content/read-content";
import { splitSections } from "../src/content/sections";
import { englishPath } from "../src/i18n/url-patterns";
import { parseBuildEnv } from "../src/lib/build-env";

// Brief 07, section D: Inicio and Contacto composed from the section blocks
// in the order leanmethodsmx.com.mx shows them. The expectations read the
// page's own text (content/es/inicio.md), so a Doc edit moves them with it.
// a11y.spec.ts runs axe on both pages, light and dark.

const env = parseBuildEnv(process.env);
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const PAGES = ["/", "/contacto"];
const CTA_TITLE = /listo para resolverlo/iu;
const COPY_EMAIL = /^Copiar correo/u;
const PALETTE = "Buscar en el sitio";
const FIRST_OPEN_MS = 15_000;
/** `--muted` (#f3f7fa): the form's panel on light. */
const MUTED = "rgb(243, 247, 250)";
/**
 * A Suspense boundary the prerender did not finish in place: a pending one
 * (its placeholder, and the inline `$RC` script that moves the content in
 * from after the footer) or one that threw (left for the browser, `$RX`).
 * Without JavaScript that content never shows.
 */
const OUT_OF_ORDER = /<!--\$[?!]-->|\$R[CX]\(/u;

const content = readContent();
/** The pages the build prerenders, as vite.config.ts lists them. */
const spanishPages = content.sources.pages.map((page) => page.path);
const PRERENDERED = [
  ...spanishPages,
  ...(env.FEATURE_EN
    ? spanishPages.flatMap((path) => englishPath(path) ?? [])
    : []),
];

const home = content.pages.find(
  (page) => page.id === "inicio" && page.locale === "es"
);
const { intro, sections: services } = outline(home?.blocks ?? []);
// The three methods: the ### before the first ##, with no heading over
// them (MX has none).
const { lead, sections: methods } = splitSections(intro, 3);
const METHOD_TITLES = methods.map((method) => method.heading.text);
const STATEMENT = plainText(paragraphs(lead)[1] ?? []);
const CARDS = services.map((section) => {
  const blocks = section.parts[0]?.blocks ?? [];
  return {
    title: section.parts[0]?.heading.text ?? "",
    href: firstLink(blocks)?.href ?? "",
  };
});

/** A locator's box, failing the test when it is not rendered. */
async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found).not.toBeNull();
  return found ?? { x: 0, y: 0, width: 0, height: 0 };
}

/** The method tiles' list: the one holding the first method's heading. */
function tilesOf(main: Locator) {
  return main.getByRole("list").filter({
    has: main
      .page()
      .getByRole("heading", { name: METHOD_TITLES[0], exact: true }),
  });
}

/** The card titled `title`: an exact heading, not a word in a body. */
function card(main: Locator, title: string) {
  return main.locator("article", {
    has: main.page().getByRole("heading", { name: title, exact: true }),
  });
}

/**
 * The form's panel: its nearest ancestor that paints a background, however
 * many wrappers the lazy form adds. Its color and its box in the viewport.
 */
function panelOf(form: Locator) {
  return form.evaluate((node) => {
    let panel = node.parentElement;
    while (
      panel &&
      getComputedStyle(panel).backgroundColor === "rgba(0, 0, 0, 0)"
    ) {
      panel = panel.parentElement;
    }
    const { x, y, width, height } = panel?.getBoundingClientRect() ?? {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    };
    const background = panel ? getComputedStyle(panel).backgroundColor : "";
    return { background, x, y, width, height };
  });
}

/** Keys and taps before hydration reach no handler. */
async function waitForHydration(page: Page) {
  // TanStack deletes its bootstrap global once the page has hydrated.
  await page.waitForFunction(() => !("$_TSR" in window));
}

/** What the largest contentful paint so far painted, as a test reads it. */
function largestPaint(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{
        tag: string;
        priority: string | null;
        loading: string | null;
      }>((resolve) => {
        new PerformanceObserver((list) => {
          const last = list.getEntries().at(-1);
          const element =
            last instanceof LargestContentfulPaint ? last.element : null;
          resolve({
            tag: element?.tagName ?? "",
            priority: element?.getAttribute("fetchpriority") ?? null,
            loading: element?.getAttribute("loading") ?? null,
          });
        }).observe({ type: "largest-contentful-paint", buffered: true });
      })
  );
}

test("the home's blocks come in the MX order", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/");
  const main = page.getByRole("main");
  const tiles = tilesOf(main);
  const blocks = [
    main.getByRole("heading", { level: 1, name: "Consultoría", exact: true }),
    tiles,
    main.getByText(STATEMENT),
    ...CARDS.map(({ title }) =>
      main.getByRole("heading", { level: 2, name: title, exact: true })
    ),
    main.getByRole("heading", {
      level: 2,
      name: "Algunos de nuestros clientes",
    }),
    main.getByRole("heading", { level: 2, name: CTA_TITLE }),
  ];
  const tops = (await Promise.all(blocks.map(box))).map(({ y }) => y);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));

  // A tile per method, each a photo described in Spanish, under no heading
  // of its own: MX has none, and no band carries a line MX lacks (brief 10
  // H3, S2).
  await expect(
    tiles.getByRole("listitem").getByRole("heading", { level: 2 })
  ).toHaveText(METHOD_TITLES);
  await expect(main.getByText("Nuestras metodologías")).toHaveCount(0);
  await expect(main.getByText("Metodologías que funcionan")).toHaveCount(0);
  for (const alt of await tiles
    .locator("img")
    .evaluateAll((images) =>
      images.map((image) => image.getAttribute("alt") ?? "")
    )) {
    expect(alt.length).toBeGreaterThan(10);
  }
  // Each card's pill goes where the page's text links it, named for it:
  // "Más información" on both, "Más información sobre entrenamiento" to a
  // screen reader.
  await Promise.all(
    CARDS.map(({ href, title }) =>
      expect(card(main, title).getByRole("link")).toHaveAttribute("href", href)
    )
  );
  await Promise.all(
    CARDS.flatMap(({ title }) => {
      const link = card(main, title).getByRole("link");
      return [
        expect(link).toHaveAccessibleName(
          `Más información sobre ${title.toLowerCase()}`
        ),
        expect
          .poll(() =>
            link.evaluate((node) =>
              [...node.childNodes]
                .filter(
                  (child) =>
                    !(
                      child instanceof Element &&
                      child.classList.contains("sr-only")
                    )
                )
                .map((child) => child.textContent ?? "")
                .join("")
                .trim()
            )
          )
          .toBe("Más información"),
      ];
    })
  );
  // The emphasis is the page's own (**…** in content/es/inicio.md).
  await expect(main.getByText(STATEMENT).locator("strong")).toHaveCount(1);
});

test.describe("the prerendered home, with JavaScript off", () => {
  it.use({ javaScriptEnabled: false });

  // What a visitor or a crawler without JavaScript gets: the HTML as
  // prerendered, on the desktop and the phone project alike.
  // No boundary left to fill: the every-page test below.
  it("holds the statement inside <main>", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("main").getByText(STATEMENT)).toBeVisible();
  });
});

test("no prerendered page leaves a boundary for a script to fill", async ({
  request,
}) => {
  const pages = await Promise.all(
    PRERENDERED.map(async (path) => {
      // Each path served as itself: a redirect or a 404 would test another
      // page.
      const response = await request.get(path, { maxRedirects: 0 });
      return { path, status: response.status(), html: await response.text() };
    })
  );
  expect(pages.length).toBeGreaterThan(0);
  // Paths, so a failure names every page at once.
  expect(
    pages.filter(({ status }) => status !== 200).map(({ path }) => path)
  ).toEqual([]);
  expect(
    pages.filter(({ html }) => OUT_OF_ORDER.test(html)).map(({ path }) => path)
  ).toEqual([]);
});

for (const width of [768, 1024]) {
  test(`at ${width} px each method tile stays square, its photo above the panel`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const tiles = tilesOf(page.getByRole("main")).locator("article");
    await expect(tiles).toHaveCount(3);
    const shapes = await tiles.evaluateAll((articles) =>
      articles.map((article) => {
        const tile = article.getBoundingClientRect();
        const panel = article.lastElementChild?.getBoundingClientRect();
        return {
          square: Math.abs(tile.height - tile.width) <= 1,
          // The photo shows above the panel: it covers less than 3/4.
          photo: panel ? panel.height < tile.height * 0.75 : false,
        };
      })
    );
    expect(shapes).toEqual(
      Array.from({ length: 3 }, () => ({ square: true, photo: true }))
    );
  });
}

test("at 1440 the first screen is the logo, the hero photo and the tiles' tops", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/");
  const hero = await box(page.locator("main img[fetchpriority='high']"));
  const tiles = await box(tilesOf(page.getByRole("main")));
  const logo = await box(page.getByRole("banner").getByRole("img"));
  expect(hero.y).toBeGreaterThanOrEqual(logo.y + logo.height);
  expect(hero.width).toBe(DESKTOP.width);
  expect(tiles.y).toBeGreaterThanOrEqual(hero.y + hero.height);
  expect(tiles.y).toBeLessThan(DESKTOP.height);
});

for (const path of PAGES) {
  test(`${path}: its photo hero is the LCP, eager at high priority, and the only one`, async ({
    page,
  }) => {
    await page.goto(path, { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(await largestPaint(page)).toEqual({
      tag: "IMG",
      priority: "high",
      loading: "eager",
    });
    await expect(page.locator("img[fetchpriority='high']")).toHaveCount(1);
  });

  test(`${path} at 390 px: no sideways scroll, a hero title of two lines at most`, async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto(path);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    // Against the requested width too: a phone emulation zooms out to fit
    // wide content, which hides the overflow from clientWidth alone.
    const overflow = await page.evaluate((width) => {
      const { clientWidth, scrollWidth } = document.documentElement;
      return scrollWidth - Math.min(clientWidth, width);
    }, PHONE.width);
    expect(overflow).toBeLessThanOrEqual(0);
    const lines = await page
      .getByRole("heading", { level: 1 })
      .evaluate(
        (h1) =>
          h1.getBoundingClientRect().height /
          Number.parseFloat(getComputedStyle(h1).lineHeight)
      );
    expect(Math.round(lines)).toBeLessThanOrEqual(2);
  });
}

test("at 390 px the home's cards stack, each the column's full width", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto("/");
  const cards = await Promise.all(
    CARDS.map(({ title }) => box(card(page.getByRole("main"), title)))
  );
  const [first, second] = cards;
  expect(first?.x).toBe(16);
  expect(first?.width).toBe(PHONE.width - 32);
  expect(second?.x).toBe(first?.x);
  expect(second?.width).toBe(first?.width);
  expect(second?.y).toBeGreaterThan((first?.y ?? 0) + (first?.height ?? 0));
});

test("the hero's chevron scrolls to the tiles and hands them focus, with no hash", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/");
  await waitForHydration(page);
  await page.getByRole("link", { name: "Ir a la siguiente sección" }).click();
  await expect(page.locator("#siguiente")).toBeFocused();
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  expect(new URL(page.url()).hash).toBe("");
});

test("/contacto: the photo hero, then the form on a light panel", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/contacto");
  // Titled as the MX page is, with no tagline (brief 10 S4b).
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contacto");
  await expect(page.getByText("Nos encantará saber de ti")).toHaveCount(0);
  const form = page.getByRole("main").locator("form");
  expect((await panelOf(form)).background).toBe(MUTED);
  // Pill fields, and a send button as wide as the form.
  const name = form.getByLabel("Nombre");
  const radius = await name.evaluate((node) =>
    Number.parseFloat(getComputedStyle(node).borderTopLeftRadius)
  );
  expect(radius).toBeGreaterThanOrEqual((await box(name)).height / 2);
  expect((await box(form.getByRole("button", { name: "Enviar" }))).width).toBe(
    (await box(form)).width
  );
});

for (const contact of env.PUBLIC_CONTACT ? [env.PUBLIC_CONTACT] : []) {
  test("at 1440 the details sit beside the form's panel, under it at 390", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/contacto");
    const main = page.getByRole("main");
    const form = main.locator("form");
    const details = main.locator("address");
    const wide = await panelOf(form);
    const beside = await box(details);
    expect(beside.x).toBeGreaterThanOrEqual(wide.x + wide.width);
    expect(beside.y).toBeLessThan(wide.y + wide.height);
    await page.setViewportSize(PHONE);
    const narrow = await panelOf(form);
    expect((await box(details)).y).toBeGreaterThanOrEqual(
      narrow.y + narrow.height
    );
  });

  test("/contacto lists Dirección, Correo, Teléfono and WhatsApp, in that order", async ({
    page,
  }) => {
    await page.goto("/contacto");
    const address = page.getByRole("main").locator("address");
    await expect(address.locator(":scope > div > p:first-child")).toHaveText([
      "Dirección",
      "Correo",
      "Teléfono",
      "WhatsApp",
    ]);
    await expect(
      address.getByRole("link", { name: contact.email })
    ).toBeVisible();
  });

  test("the palette still offers Copiar correo on /contacto", async ({
    page,
  }) => {
    await page.goto("/contacto");
    await waitForHydration(page);
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: PALETTE });
    await expect(palette).toBeVisible({ timeout: FIRST_OPEN_MS });
    await palette.getByRole("combobox").fill("copiar");
    await expect(
      palette.getByRole("option", { name: COPY_EMAIL })
    ).toContainText(contact.email);
  });
}
