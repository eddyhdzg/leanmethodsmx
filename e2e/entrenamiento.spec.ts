import type { Locator, Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import { upcomingCohorts } from "../src/content/cohort";
import { plainText } from "../src/content/markdown";
import { readContent } from "../src/content/read-content";
import { splitSections } from "../src/content/sections";
import { squash, textRuns } from "./page-text";

// Brief 07 section D for /entrenamiento and the six program pages: each laid
// out from its own content in the order the brief lists, every word of its
// Markdown on the page; the hero's photo its LCP, preloaded per set and
// fetched once, its widths pinned here as literals; and the prerendered
// HTML whole without JavaScript. axe runs on all seven, light and dark, in
// a11y.spec.ts; a program page's dates link and its form, in content.spec.ts
// and lead-form.spec.ts.

const content = readContent();
const upcoming = upcomingCohorts(content.cohorts, new Date());
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
/** `--brand-navy` (#116498): a navy band on light. */
const NAVY = "rgb(17, 100, 152)";
// messages/es.json: the section titles these pages add to their text.
const PRE_FOOTER = "¿Listo para resolverlo?";
const CERTIFICATIONS = "Certificaciones disponibles";
const NEXT_DATES = "Próximas fechas";
const ASK_FOR_DATES = "Próximas fechas: contáctanos";
const FORM = "Solicita información";
const FACTS = ["Duración", "Modalidad", "Módulos"];
const PROGRAM_FIELD = "Programa de interés";
/** The belt matrix's alt text, which reads the table out. */
const MATRIX = /^Tabla de programas: /u;
/** A certification card's photo: the class under its belt's printed name. */
const BELT_PHOTO =
  /^Participantes en un salón de entrenamiento, bajo el letrero /u;
/**
 * A Suspense boundary the prerender did not finish in place: a pending one
 * (its placeholder, and the `$RC` script that moves the content in from
 * after the footer) or one that threw (`$RX`). Without JavaScript that
 * content never shows.
 */
const OUT_OF_ORDER = /<!--\$[?!]-->|\$R[CX]\(/u;
const WIDTH = /\s(?<width>\d+w)$/u;

/** Every hero's phone set: 390 and 768 px. */
const PHONE_WIDTHS = ["390w", "768w"];
/**
 * Each program page's hero: its belt's photo (`/assets/<photo>-<hash>`) and
 * its wide set, up to the source's own width (1280 px, the Black Belt's
 * 1024).
 */
const BELT_WIDE = ["1024w", "1280w"];
const PROGRAM_HEROES = [
  { slug: "champion", photo: "fechas-champion", wide: BELT_WIDE },
  { slug: "yellow-belt", photo: "fechas-yellow-belt", wide: BELT_WIDE },
  { slug: "green-belt", photo: "fechas-green-belt", wide: BELT_WIDE },
  { slug: "black-belt", photo: "fechas-black-belt", wide: ["768w", "1024w"] },
  // No photo of its own: the Black Belt's, the belt it leads to.
  {
    slug: "upgrade-black-belt",
    photo: "fechas-black-belt",
    wide: ["768w", "1024w"],
  },
  {
    slug: "master-black-belt",
    photo: "fechas-master-black-belt",
    wide: BELT_WIDE,
  },
];
const PAGES = [
  {
    path: "/entrenamiento",
    id: "entrenamiento",
    photo: "hero-entrenamiento",
    wide: ["1280w", "1920w"],
  },
  ...PROGRAM_HEROES.map(({ slug, ...hero }) => ({
    path: `/entrenamiento/${slug}`,
    id: slug,
    ...hero,
  })),
];

function pageOf(id: string) {
  const page = content.pages.find((p) => p.id === id && p.locale === "es");
  if (!page) {
    throw new Error(`content/es/${id}.md is missing`);
  }
  return page;
}

/** A locator's box, failing the test when it is not rendered. */
async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found, String(locator)).not.toBeNull();
  return found ?? { x: 0, y: 0, width: 0, height: 0 };
}

/** Lay out what content-visibility skips below the first screen. */
async function layOutAll(page: Page) {
  await page.addStyleTag({
    content: "* { content-visibility: visible !important; }",
  });
}

async function headingsTwo(page: Page): Promise<string[]> {
  const texts = await page.locator("main h2").allTextContents();
  return texts.map(squash);
}

/** What the largest contentful paint so far painted. */
function largestPaint(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ tag: string; priority: string | null }>((resolve) => {
        new PerformanceObserver((list) => {
          const last = list.getEntries().at(-1);
          const element =
            last instanceof LargestContentfulPaint ? last.element : null;
          resolve({
            tag: element?.tagName ?? "",
            priority: element?.getAttribute("fetchpriority") ?? null,
          });
        }).observe({ type: "largest-contentful-paint", buffered: true });
      })
  );
}

/** The hero's <source> elements, in order, and the head's image preloads. */
function heroMarkup(page: Page) {
  return page.evaluate(() => {
    const picture = document
      .querySelector('main img[fetchpriority="high"]')
      ?.closest("picture");
    const sources = [...(picture?.querySelectorAll("source") ?? [])].map(
      (source) => ({
        type: source.getAttribute("type") ?? "",
        media: source.getAttribute("media"),
        sizes: source.getAttribute("sizes"),
        srcset: source.getAttribute("srcset") ?? "",
      })
    );
    const preloads = [
      ...document.querySelectorAll('link[rel="preload"][as="image"]'),
    ].map((link) => ({
      type: link.getAttribute("type") ?? "",
      media: link.getAttribute("media"),
      sizes: link.getAttribute("imagesizes"),
      srcset: link.getAttribute("imagesrcset") ?? "",
      priority: link.getAttribute("fetchpriority"),
    }));
    return { preloads, sources };
  });
}

const candidates = (srcset: string) =>
  srcset.split(",").map((candidate) => candidate.trim());
const widthsOf = (srcset: string) =>
  candidates(srcset).map((c) => WIDTH.exec(c)?.groups?.width ?? c);
const urlsOf = (srcset: string) =>
  candidates(srcset).map((c) => c.split(" ")[0] ?? "");

test("every program in the Sheet has its hero listed here", () => {
  expect(content.programs.map((program) => program.slug).sort()).toEqual(
    PROGRAM_HEROES.map((hero) => hero.slug).sort()
  );
});

for (const { path, id, photo, wide } of PAGES) {
  test(`${path}: the ${photo} hero is the LCP, at 390 and 768 px on a phone, preloaded as its <source> and fetched once`, async ({
    page,
  }) => {
    const images: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "image") {
        images.push(new URL(request.url()).pathname);
      }
    });
    await page.goto(path, { waitUntil: "load" });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const priority = page.locator("img[fetchpriority='high']");
    await expect(priority).toHaveCount(1);
    await expect(priority).toHaveAttribute("loading", "eager");
    expect(await largestPaint(page)).toEqual({ tag: "IMG", priority: "high" });

    const { preloads, sources } = await heroMarkup(page);
    // The phone set, then the wide one, each AVIF before WebP.
    expect(sources.map(({ media, type }) => [type, media])).toEqual([
      ["image/avif", "(max-width: 767px)"],
      ["image/webp", "(max-width: 767px)"],
      ["image/avif", null],
      ["image/webp", null],
    ]);
    expect(sources.map(({ srcset }) => widthsOf(srcset))).toEqual([
      PHONE_WIDTHS,
      PHONE_WIDTHS,
      wide,
      wide,
    ]);
    const files = sources.flatMap(({ srcset }) => urlsOf(srcset));
    expect(
      files.filter((file) => !file.startsWith(`/assets/${photo}-`))
    ).toEqual([]);
    // A preload per set, the twin of its AVIF <source>.
    const [phoneSet, , wideSet] = sources;
    expect(preloads).toEqual([
      {
        type: "image/avif",
        media: "(max-width: 767px)",
        sizes: phoneSet?.sizes,
        srcset: phoneSet?.srcset,
        priority: "high",
      },
      {
        type: "image/avif",
        media: "(min-width: 768px)",
        sizes: wideSet?.sizes,
        srcset: wideSet?.srcset,
        priority: "high",
      },
    ]);
    // One file of the hero, whichever set and width the screen took.
    expect(images.filter((image) => files.includes(image))).toHaveLength(1);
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
    await phone.goto(path);
    // Every photo, lazy ones included: the most a visitor can download.
    await phone.evaluate(() => {
      for (const img of document.querySelectorAll("img")) {
        img.loading = "eager";
      }
    });
    await phone.waitForLoadState("networkidle");
    const bytes = await phone.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter(
          (entry) =>
            entry instanceof PerformanceResourceTiming &&
            entry.initiatorType === "img"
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
    await layOutAll(page);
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

  test(`${path} shows every word of its content/es Markdown`, async ({
    page,
  }) => {
    const source = pageOf(id);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      source.title
    );
    const text = squash(
      await page.locator("main").evaluate((main) => main.textContent ?? "")
    );
    expect(
      textRuns(source.blocks).filter((run) => !text.includes(run))
    ).toEqual([]);
  });
}

test("/entrenamiento runs the hero, the call on navy, the modalities, the belt matrix, a card per certification and the next dates", async ({
  page,
}) => {
  const training = pageOf("entrenamiento");
  const { sections } = splitSections(training.blocks);
  const [call, modes] = sections;
  const modeNames =
    modes?.blocks.flatMap((block) =>
      block.type === "list"
        ? block.items.map((item) => plainText(item.children))
        : []
    ) ?? [];
  await page.setViewportSize(DESKTOP);
  await page.goto("/entrenamiento");
  await layOutAll(page);
  const main = page.getByRole("main");
  const matrix = main.getByRole("img", { name: MATRIX });
  const blocks = [
    main.getByRole("heading", { level: 1, name: training.title }),
    main.getByRole("heading", { level: 2, name: call?.heading.text }),
    main.getByRole("heading", { level: 2, name: modes?.heading.text }),
    matrix,
    main.getByRole("heading", { level: 2, name: CERTIFICATIONS }),
    ...content.programs.map((program) =>
      main.getByRole("heading", { level: 3, name: program.name, exact: true })
    ),
    main.getByRole("heading", { level: 2, name: NEXT_DATES, exact: true }),
    main.getByRole("heading", { level: 2, name: PRE_FOOTER }),
  ];
  const tops = (await Promise.all(blocks.map(box))).map(({ y }) => y);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));

  // The call is a navy band; the modalities, two photos named by the
  // page's list, each described in Spanish.
  await expect(main.locator(`#${call?.heading.id}`)).toHaveCSS(
    "background-color",
    NAVY
  );
  const modeItems = main.locator(`#${modes?.heading.id} li`);
  await expect(modeItems).toHaveText(modeNames);
  for (const alt of await modeItems
    .locator("img")
    .evaluateAll((images) =>
      images.map((image) => image.getAttribute("alt") ?? "")
    )) {
    expect(alt.length).toBeGreaterThan(10);
  }
  // The matrix's alt text reads the whole table out, belt by belt.
  const described = (await matrix.getAttribute("alt")) ?? "";
  for (const belt of ["Champion", "Yellow Belt", "Green Belt", "Black Belt"]) {
    expect(described).toContain(belt);
  }

  // A card per program: its belt's photo, hours and modality, and the
  // brand pill to its page.
  await Promise.all(
    content.programs.map(async (program) => {
      const card = main.locator("li > article", {
        has: page.getByRole("heading", {
          level: 3,
          name: program.name,
          exact: true,
        }),
      });
      await expect(card.locator("img")).toHaveAttribute("alt", BELT_PHOTO);
      await expect(card).toContainText(`${program.hours} horas`);
      await expect(card.getByRole("link")).toHaveAttribute(
        "href",
        `/entrenamiento/${program.slug}`
      );
    })
  );

  // The next cohort, or with none announced, the call to get in touch.
  const next = main.locator("section", {
    has: page.getByRole("heading", { level: 2, name: NEXT_DATES, exact: true }),
  });
  const [soonest] = upcoming;
  const soonestName = soonest
    ? (content.programs.find((program) => program.slug === soonest.program)
        ?.name ?? soonest.program)
    : null;
  await expect(next).toContainText(soonestName ?? ASK_FOR_DATES);
  await expect(
    next.locator('a[href="/contacto"]', { hasText: ASK_FOR_DATES })
  ).toHaveCount(soonest ? 0 : 1);
});

test("/entrenamiento/green-belt runs the belt hero, the facts card beside the opening, the details, then the dates beside the form", async ({
  page,
}) => {
  const greenBelt = pageOf("green-belt");
  const { lead, sections } = splitSections(greenBelt.blocks);
  const opening = textRuns(lead).find((run) => run.length > 40) ?? "";
  await page.setViewportSize(DESKTOP);
  await page.goto("/entrenamiento/green-belt");
  await layOutAll(page);
  const main = page.getByRole("main");
  const title = main.getByRole("heading", { level: 1 });
  // The title on the navy band that hides the belt's name printed on the
  // photo.
  await expect(title).toHaveText(greenBelt.title);
  const band = await title.evaluate((h1) => {
    const strip = h1.parentElement?.parentElement;
    return strip ? getComputedStyle(strip).backgroundColor : "";
  });
  expect(band).toBe(NAVY);
  // The facts, a card in two columns, on the opening's right.
  const facts = main.locator("dl").first();
  await expect(facts.locator("dt")).toHaveText(FACTS);
  const rows = await Promise.all(
    (await facts.locator(":scope > div").all()).map(async (row) => ({
      term: await box(row.locator("dt")),
      value: await box(row.locator("dd")),
    }))
  );
  expect(rows).toHaveLength(FACTS.length);
  for (const { term, value } of rows) {
    expect(value.x).toBeGreaterThan(term.x + term.width);
    expect(Math.abs(value.y - term.y)).toBeLessThan(term.height);
  }
  const text = await box(main.locator("p", { hasText: opening }));
  const card = await box(facts);
  expect(card.x).toBeGreaterThanOrEqual(text.x + text.width);
  expect(card.y).toBeLessThan(text.y + text.height);

  const blocks = [
    title,
    main.locator("p", { hasText: opening }),
    ...sections.map((section) =>
      main.getByRole("heading", { level: 2, name: section.heading.text })
    ),
    main.getByRole("heading", { level: 2, name: NEXT_DATES, exact: true }),
    main.getByRole("heading", { level: 2, name: PRE_FOOTER }),
  ];
  const tops = (await Promise.all(blocks.map(box))).map(({ y }) => y);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  // The form sits beside the dates, the program already chosen.
  const dates = await box(
    main.getByRole("heading", { level: 2, name: NEXT_DATES, exact: true })
  );
  const form = await box(main.getByRole("heading", { level: 2, name: FORM }));
  expect(form.x).toBeGreaterThan(dates.x + dates.width);
  await expect(main.getByLabel(PROGRAM_FIELD)).toHaveValue("green-belt");
});

for (const { slug } of PROGRAM_HEROES) {
  test(`/entrenamiento/${slug} is the shared program page`, async ({
    page,
  }) => {
    const program = pageOf(slug);
    const facts = content.programs.find((p) => p.slug === slug)?.modules
      ? FACTS
      : FACTS.slice(0, 2);
    await page.goto(`/entrenamiento/${slug}`);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText(
      program.title
    );
    await expect(main.locator("dl").first().locator("dt")).toHaveText(facts);
    expect(await headingsTwo(page)).toEqual([
      ...splitSections(program.blocks).sections.map(
        (section) => section.heading.text
      ),
      NEXT_DATES,
      FORM,
      PRE_FOOTER,
    ]);
    await expect(main.getByLabel(PROGRAM_FIELD)).toHaveValue(slug);
  });
}

test("the seven pages are prerendered whole, no boundary left for a script to fill", async ({
  request,
}) => {
  const pages = await Promise.all(
    PAGES.map(async ({ path }) => {
      // Each path served as itself: a redirect would test another page.
      const response = await request.get(path, { maxRedirects: 0 });
      return { path, status: response.status(), html: await response.text() };
    })
  );
  expect(
    pages.filter(({ status }) => status !== 200).map(({ path }) => path)
  ).toEqual([]);
  expect(
    pages.filter(({ html }) => OUT_OF_ORDER.test(html)).map(({ path }) => path)
  ).toEqual([]);
});

test.describe("with JavaScript off", () => {
  it.use({ javaScriptEnabled: false });

  it("/entrenamiento shows its certifications and the next dates", async ({
    page,
  }) => {
    await page.goto("/entrenamiento");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await Promise.all(
      content.programs.map((program) =>
        expect(
          main.getByRole("link", {
            name: `Certificación ${program.name}`,
            exact: true,
          })
        ).toBeVisible()
      )
    );
    await expect(
      main.getByRole("heading", { level: 2, name: NEXT_DATES, exact: true })
    ).toBeVisible();
  });

  for (const { slug } of PROGRAM_HEROES) {
    it(`/entrenamiento/${slug} shows its facts, its details and the form`, async ({
      page,
    }) => {
      const program = pageOf(slug);
      await page.goto(`/entrenamiento/${slug}`);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(
        program.title
      );
      await expect(main.locator("dl").first()).toBeVisible();
      await expect(
        main.getByRole("heading", {
          level: 2,
          name: splitSections(program.blocks).sections.at(-1)?.heading.text,
        })
      ).toBeVisible();
      await expect(main.getByLabel(PROGRAM_FIELD)).toHaveValue(slug);
    });
  }
});
