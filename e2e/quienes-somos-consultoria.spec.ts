import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import type { Block } from "../src/content/markdown";
import { readContent } from "../src/content/read-content";
import { splitSections } from "../src/content/sections";
import { squash, textRuns } from "./page-text";

// Brief 07 section D for /quienes-somos and /consultoria: each page laid out
// in bands from its own content, in both sites' order, every word of its
// Markdown on the page, the hero's photo its LCP. axe runs on both, light
// and dark, in a11y.spec.ts.

const content = readContent();
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
/** `--brand-navy` (#116498): a navy band on light. */
const NAVY = "rgb(17, 100, 152)";
// messages/es.json: the pre-footer, the clients and testimonials titles,
// and the five method names under the consulting icons, as MX writes them,
// each linking to its section on Planeación estratégica.
const PRE_FOOTER = "¿Listo para resolverlo con Lean Methods?";
const CLIENTS = "Algunos de nuestros clientes";
const TESTIMONIALS = "Casos de éxito";
const METHODS = [
  { name: "Pensamiento Estratégico", id: "pensamiento-estrategico" },
  { name: "Construcción Estratégica", id: "construccion-de-estrategia" },
  { name: "Planificación Estratégica", id: "planificacion-estrategica" },
  {
    name: "Implementación y Transformación",
    id: "implementacion-y-transformacion",
  },
  { name: "Gestión Diaria", id: "gestion-diaria" },
];
const PLANNING = "/consultoria/planeacion-estrategica";
/** The planning page's three BMGI diagrams: their alt text, their section. */
const DIAGRAMS = [
  {
    alt: "Matriz X de Planificación Hoshin (BMGI)",
    section: "planificacion-estrategica",
  },
  {
    alt: "Breakthrough Transformation de BMGI",
    section: "implementacion-y-transformacion",
  },
  { alt: "Triángulo de Liderazgo de BMGI", section: "gestion-diaria" },
];
/** A lossless WebP: its first chunk, after RIFF....WEBP, is VP8L. */
const LOSSLESS_WEBP = "VP8L";

function blocksOf(id: string): Block[] {
  const page = content.pages.find((p) => p.id === id && p.locale === "es");
  if (!page) {
    throw new Error(`content/es/${id}.md is missing`);
  }
  return page.blocks;
}

/** The page's `##` and `###` titles from its Markdown, by heading id. */
function titlesOf(id: string) {
  const { sections } = splitSections(blocksOf(id));
  const section = (sectionId: string) =>
    sections.find((s) => s.heading.id === sectionId);
  return {
    all: sections.map((s) => s.heading.text),
    h2: (sectionId: string) => section(sectionId)?.heading.text ?? sectionId,
    parts: (sectionId: string) =>
      splitSections(section(sectionId)?.blocks ?? [], 3).sections.map(
        (part) => part.heading.text
      ),
  };
}

async function headings(page: Page): Promise<string[]> {
  const texts = await page.locator("main").locator("h2, h3").allTextContents();
  return texts.map(squash);
}

/** The LCP candidate so far: its tag, its fetchpriority, and if it is in the
 * page's first section, the hero. */
function largestPaint(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ hero: boolean; priority: string | null; tag: string }>(
        (resolve) => {
          new PerformanceObserver((list) => {
            const entry = list.getEntries().at(-1);
            const element =
              entry && "element" in entry && entry.element instanceof Element
                ? entry.element
                : null;
            resolve({
              hero:
                element?.closest("section") ===
                document.querySelector("main article > section"),
              priority: element?.getAttribute("fetchpriority") ?? null,
              tag: element?.tagName ?? "",
            });
          }).observe({ type: "largest-contentful-paint", buffered: true });
        }
      )
  );
}

const PAGES = [
  { path: "/quienes-somos", id: "quienes-somos" },
  { path: "/consultoria", id: "consultoria" },
];

for (const { path, id } of PAGES) {
  test(`${path} shows every word of content/es/${id}.md`, async ({ page }) => {
    await page.goto(path);
    const title =
      content.pages.find((p) => p.id === id && p.locale === "es")?.title ?? id;
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    const text = squash(
      await page.locator("main").evaluate((main) => main.textContent ?? "")
    );
    expect(textRuns(blocksOf(id)).filter((run) => !text.includes(run))).toEqual(
      []
    );
  });

  test(`${path}'s LCP is the hero photo, fetched at high priority`, async ({
    page,
  }) => {
    await page.goto(path);
    const priority = page.locator('img[fetchpriority="high"]');
    await expect(priority).toHaveCount(1);
    await expect(priority).toHaveAttribute("loading", "eager");
    await expect
      .poll(() => largestPaint(page))
      .toEqual({ hero: true, priority: "high", tag: "IMG" });
  });

  test(`${path} fits a 390 px phone, its title in two lines at most`, async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto(path);
    // Lay out what content-visibility skips below the first screen, or its
    // overflow would go unmeasured.
    await page.addStyleTag({
      content: "* { content-visibility: visible !important; }",
    });
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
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

test("/quienes-somos runs roots, figures, the steps over the beach band, the principles on navy, the map, the letter and the clients", async ({
  page,
}) => {
  const titles = titlesOf("quienes-somos");
  const solution = "la-solucion-esta-dentro-de-su-empresa";
  const principles = "nuestros-principios-basicos";
  await page.goto("/quienes-somos");
  // The headings keep the Markdown's order; the steps are a list, not
  // headings, so none lands under the wrong section.
  expect(await headings(page)).toEqual([
    titles.h2("nuestras-raices"),
    titles.h2("nuestra-trayectoria"),
    titles.h2(solution),
    titles.h2(principles),
    ...titles.parts(principles),
    titles.h2("presencia-global-con-un-impacto-local"),
    titles.h2("mensaje-del-director"),
    ...(content.testimonials.length > 0 ? [TESTIMONIALS] : []),
    CLIENTS,
    PRE_FOOTER,
  ]);
  // The solution's ### parts as the steps, right before its band.
  const steps = page.locator("main ol").first();
  expect(
    await steps.locator(":scope > li > div > p:first-child").allTextContents()
  ).toEqual(titles.parts(solution));
  expect(
    await steps.evaluate((ol) => ol.parentElement?.nextElementSibling?.id)
  ).toBe(solution);
  // The beach band is a photo behind a veil, the principles a navy band.
  await expect(page.locator(`#${solution} img`)).toHaveAttribute("alt", "");
  await expect(page.locator(`#${principles}`)).toHaveCSS(
    "background-color",
    NAVY
  );
  // Where /mensaje-del-director redirects (src/lib/redirects.ts).
  await expect(
    page.locator("#mensaje-del-director").getByRole("heading", { level: 2 })
  ).toHaveText(titles.h2("mensaje-del-director"));
});

test("/quienes-somos stacks its step cards full width on a 390 px phone", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto("/quienes-somos");
  const cards = page.locator("main ol > li > div");
  const widths = await cards.evaluateAll((divs) =>
    divs.map((div) => div.getBoundingClientRect().width)
  );
  expect(widths).toHaveLength(3);
  // The page column: 390 px less two 16 px gutters.
  expect(Math.min(...widths)).toBeGreaterThanOrEqual(PHONE.width - 32 - 1);
});

test("/consultoria runs the opening, the five method icons, then each service beside its photo, alternating", async ({
  page,
}) => {
  const titles = titlesOf("consultoria");
  await page.setViewportSize(DESKTOP);
  await page.goto("/consultoria");
  expect(await headings(page)).toEqual([...titles.all, PRE_FOOTER]);
  // The five MX methods, each its icon over its name, a link to its
  // section on Planeación estratégica. The icons are lazy images: each
  // has loaded once the row is in view.
  const main = page.getByRole("main");
  await Promise.all(
    METHODS.map(({ id, name }) =>
      expect(main.getByRole("link", { name, exact: true })).toHaveAttribute(
        "href",
        `${PLANNING}#${id}`
      )
    )
  );
  const icons = main.locator(`a[href^="${PLANNING}#"] img`);
  await expect(icons).toHaveCount(METHODS.length);
  await icons.first().scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      icons.evaluateAll(
        (images) =>
          images.filter(
            (image) =>
              image instanceof HTMLImageElement && image.naturalWidth > 0
          ).length
      )
    )
    .toBe(METHODS.length);
  // Photo left, then right, and so on: each band's photo against its h2.
  const bands = page.locator("main article section[id]:has(img)");
  const sides = await bands.evaluateAll((sections) =>
    sections.map((section) => {
      const photo = section.querySelector("img")?.getBoundingClientRect();
      const title = section.querySelector("h2")?.getBoundingClientRect();
      return photo && title && photo.left < title.left ? "left" : "right";
    })
  );
  expect(sides).toEqual(["left", "right", "left"]);
});

test("/quienes-somos's hero links to its roots, as MX does, with no hash", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/quienes-somos");
  // Hydrated: TanStack deletes its bootstrap global then.
  await page.waitForFunction(() => !("$_TSR" in window));
  const link = page
    .locator("main article > section")
    .first()
    .getByRole("link", { name: "Conoce más sobre nosotros", exact: true });
  await expect(link).toHaveAttribute("href", "#nuestras-raices");
  await link.click();
  await expect(page.locator("#nuestras-raices")).toBeFocused();
  expect(new URL(page.url()).hash).toBe("");
});

test(`${PLANNING} shows each method's MX icon and the three BMGI diagrams, lossless, lazy and sized`, async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto(PLANNING);
  const main = page.getByRole("main");
  // One hero, at high priority; every other image lazy, with its size.
  await expect(main.locator('img[fetchpriority="high"]')).toHaveCount(1);
  const images = await main.locator("img").evaluateAll((all) =>
    all.map((image) => ({
      sized: image.hasAttribute("width") && image.hasAttribute("height"),
      lazy: image.getAttribute("loading") === "lazy",
      hero: image.getAttribute("fetchpriority") === "high",
    }))
  );
  expect(images.filter((image) => !image.sized)).toEqual([]);
  expect(images.filter((image) => !(image.hero || image.lazy))).toEqual([]);
  // An icon above each method's title, and the diagrams in their
  // sections, named, each a button to the lightbox.
  await Promise.all(
    METHODS.map(({ id }) =>
      expect(main.locator(`section#${id} img[alt=""]`)).toHaveCount(1)
    )
  );
  const diagrams = DIAGRAMS.map(({ alt, section }) =>
    main.locator(`section#${section}`).getByRole("img", { name: alt })
  );
  await Promise.all(diagrams.map((diagram) => expect(diagram).toHaveCount(1)));
  await expect(
    main.getByText("BMGI's X-Matrix", { exact: true })
  ).toBeVisible();
  // Loaded once asked for (lazy until then), the eight are lossless WebP:
  // the diagrams' the same bytes the lightbox opens.
  const art = [
    ...METHODS.map(({ id }) => main.locator(`section#${id} img[alt=""]`)),
    ...diagrams,
  ];
  await main.locator("img").evaluateAll((all) => {
    for (const image of all) {
      if (image instanceof HTMLImageElement) {
        image.loading = "eager";
      }
    }
  });
  const sources = await Promise.all(
    art.map(async (image) => {
      await expect
        .poll(() =>
          image.evaluate(
            (node) => node instanceof HTMLImageElement && node.naturalWidth > 0
          )
        )
        .toBe(true);
      return image.evaluate((node) =>
        node instanceof HTMLImageElement ? node.currentSrc : ""
      );
    })
  );
  const chunks = await Promise.all(
    sources.map(async (src) =>
      (await (await page.request.get(src)).body())
        .subarray(12, 16)
        .toString("latin1")
    )
  );
  expect(chunks).toEqual(art.map(() => LOSSLESS_WEBP));
  // The X-Matrix opens in the lightbox, named by its alt text.
  const [matrix] = DIAGRAMS;
  await main
    .getByRole("button", { name: `Ampliar imagen: ${matrix?.alt}` })
    .click();
  await expect(page.getByRole("dialog", { name: matrix?.alt })).toBeVisible();
});
