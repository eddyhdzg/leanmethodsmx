import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import type { Block, Inline, ListItem } from "../src/content/markdown";
import { readContent } from "../src/content/read-content";
import { splitSections } from "../src/content/sections";

// Brief 07 section D for /quienes-somos and /consultoria: each page laid out
// in bands from its own content, in both sites' order, every word of its
// Markdown on the page, the hero's photo its LCP. axe runs on both, light
// and dark, in a11y.spec.ts.

const content = readContent();
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const WHITESPACE = /\s+/gu;
/** A page's hero photo, any set, any width. */
const HERO_FILE =
  /\/assets\/hero-(?:quienes-somos|consultoria)-[\w-]+\.(?:avif|webp)$/u;
/** The method icons' sprite (/consultoria). */
const SPRITE_FILE = /\/assets\/method-icons-[\w-]+\.svg$/u;
/** `--brand-navy` (#116498): a navy band on light. */
const NAVY = "rgb(17, 100, 152)";
// messages/es.json: the pre-footer, the clients and testimonials titles,
// and the four method names under the consulting icons.
const PRE_FOOTER = "¿Listo para resolverlo?";
const CLIENTS = "Algunos de nuestros clientes";
const TESTIMONIALS = "Casos de éxito";
const METHODS = [
  "Pensamiento estratégico",
  "Construcción de estrategia",
  "Implementación y transformación",
  "Gestión diaria",
];

const squash = (text: string) => text.replace(WHITESPACE, " ").trim();

function blocksOf(id: string): Block[] {
  const page = content.pages.find((p) => p.id === id && p.locale === "es");
  if (!page) {
    throw new Error(`content/es/${id}.md is missing`);
  }
  return page.blocks;
}

/** Each run of text, a link's or a bold figure's apart from the rest. */
function runs(nodes: Inline[]): string[] {
  return nodes.flatMap((node) =>
    node.type === "text" ? [node.value] : runs(node.children)
  );
}

/** A list item's runs and its sub-items', at any depth. */
function itemRuns(items: ListItem[]): string[] {
  return items.flatMap((item) => [
    ...runs(item.children),
    ...itemRuns(item.items),
  ]);
}

function textRuns(blocks: Block[]): string[] {
  return blocks
    .flatMap((block) =>
      block.type === "list" ? itemRuns(block.items) : runs(block.children)
    )
    .map(squash)
    .filter(Boolean);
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

/**
 * For each hero preload, whether its srcset, sizes and priority match the
 * hero's <source> for the same viewports (the phone set has `media`; the
 * wide one is the source without it).
 */
function preloadsMatchSources(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('link[rel="preload"][as="image"]')].map(
      (link) => {
        const media = link.getAttribute("media") ?? "";
        const picture = document.querySelector(
          "main article > section picture"
        );
        const source = [
          ...(picture?.querySelectorAll('source[type="image/avif"]') ?? []),
        ].find((candidate) =>
          media.includes("max-width")
            ? candidate.getAttribute("media") === media
            : !candidate.hasAttribute("media")
        );
        return (
          Boolean(source) &&
          link.getAttribute("imagesrcset") === source?.getAttribute("srcset") &&
          link.getAttribute("imagesizes") === source?.getAttribute("sizes") &&
          link.getAttribute("fetchpriority") === "high"
        );
      }
    )
  );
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

  test(`${path}'s LCP is the hero photo, preloaded and fetched once at high priority`, async ({
    page,
  }) => {
    const heroes: string[] = [];
    page.on("request", (request) => {
      if (HERO_FILE.test(request.url())) {
        heroes.push(request.url());
      }
    });
    await page.goto(path);
    const priority = page.locator('img[fetchpriority="high"]');
    await expect(priority).toHaveCount(1);
    await expect(priority).toHaveAttribute("loading", "eager");
    await expect
      .poll(() => largestPaint(page))
      .toEqual({ hero: true, priority: "high", tag: "IMG" });
    // A preload per set, each the twin of its <source> (media, srcset,
    // sizes): the browser reuses it, so the photo downloads once.
    expect(await preloadsMatchSources(page)).toEqual([true, true]);
    expect(heroes).toHaveLength(1);
  });

  test(`${path} weighs under 600 KB of images on a 390 px phone at 3x`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: PHONE,
      deviceScaleFactor: 3,
      isMobile: true,
    });
    const phone = await context.newPage();
    const sprite =
      path === "/consultoria" ? phone.waitForResponse(SPRITE_FILE) : null;
    await phone.goto(path);
    // Every photo, lazy ones included, and the icons' sprite, which loads
    // as its row comes near: the most a visitor can download.
    await phone.evaluate(() => {
      for (const img of document.querySelectorAll("img")) {
        img.loading = "eager";
      }
    });
    if (sprite) {
      await phone.getByText(METHODS[0] ?? "").scrollIntoViewIfNeeded();
      await (await sprite).finished();
    }
    await phone.waitForLoadState("networkidle");
    // The photos (<img> and <source> load as "img") and the icon sprite,
    // which a <use> names with the symbol's #fragment.
    const bytes = await phone.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter(
          (entry) =>
            entry instanceof PerformanceResourceTiming &&
            (entry.initiatorType === "img" ||
              new URL(entry.name).pathname.endsWith(".svg"))
        )
        .reduce(
          (sum, entry) =>
            sum +
            (entry instanceof PerformanceResourceTiming
              ? entry.encodedBodySize
              : 0),
          0
        )
    );
    await context.close();
    expect(bytes).toBeLessThan(600 * 1024);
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

test("/consultoria runs the opening, the four method icons, then each service beside its photo, alternating", async ({
  page,
}) => {
  const titles = titlesOf("consultoria");
  await page.setViewportSize(DESKTOP);
  await page.goto("/consultoria");
  expect(await headings(page)).toEqual([...titles.all, PRE_FOOTER]);
  // The four method names under their icons, which draw from the sprite
  // once the row comes near; a <use> that found nothing (a sprite that
  // fails to load or parse) has an empty box.
  await page.getByText(METHODS[0] ?? "").scrollIntoViewIfNeeded();
  const methods = page
    .getByRole("listitem")
    .filter({ has: page.locator("svg") });
  await Promise.all(
    METHODS.map((name) =>
      expect(methods.filter({ hasText: name })).toHaveCount(1)
    )
  );
  await expect
    .poll(() =>
      page
        .locator("main li > svg > use")
        .evaluateAll(
          (uses) =>
            uses.filter(
              (use) =>
                use instanceof SVGGraphicsElement && use.getBBox().width > 0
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
  expect(sides).toEqual(["left", "right", "left", "right"]);
});
