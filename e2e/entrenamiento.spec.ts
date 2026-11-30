import type { Locator, Page } from "@playwright/test";
import { expect, test as it, test } from "@playwright/test";
import { upcomingCohorts } from "../src/content/cohort";
import { plainText } from "../src/content/markdown";
import { readContent } from "../src/content/read-content";
import type { Section } from "../src/content/sections";
import { splitSections } from "../src/content/sections";
import { squash, textRuns } from "./page-text";

// Brief 07 section D for /entrenamiento and the six program pages, then
// ¿Qué programa elegir?, the calendar and Planeación: each laid out from its
// own content in the order the brief lists, every word of its Markdown on
// the page (brief 09: in the MX words, src/content/mx-copy.test.tsx); the
// hero's photo its LCP, preloaded per set and fetched once, its widths
// pinned here as literals; and the prerendered HTML whole without
// JavaScript. axe runs on all of them, light and dark, in a11y.spec.ts; a
// program page's dates link and its form, in content.spec.ts and
// lead-form.spec.ts; the lightbox, in lightbox.spec.ts.

const content = readContent();
const upcoming = upcomingCohorts(content.cohorts, new Date());
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
/** `--brand-navy` (#116498): a navy band on light. */
const NAVY = "rgb(17, 100, 152)";
// messages/es.json: the section titles these pages add to their text.
const PRE_FOOTER = "¿Listo para resolverlo?";
const CERTIFICATIONS = "Explora las certificaciones disponibles";
const UPCOMING = "Próximos entrenamientos";
const NEXT_DATES = "Próximas fechas";
const ASK_FOR_DATES = "Próximas fechas: contáctanos";
const DETAILS = "Detalles de la Certificación";
const FORM = "Solicitud de información";
const ORIGINAL = "Ver imagen original";
const FACTS = ["Duración", "Modalidad", "Módulos"];
const PROGRAM_FIELD = "Programa de interés";
/** The program table's caption. */
const MATRIX = "Programas: fases que cubre cada certificación";
/** A card's pill: "Entrenamiento", the program in its accessible name. */
const TRAINING_PILL = /^Entrenamiento: Certificación /u;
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
/** The scripts a page's HTML loads at once: modulepreloads and scripts. */
const FIRST_LOAD_JS =
  /<(?:link[^>]*\srel="modulepreload"[^>]*\shref|script[^>]*\ssrc)="(?<src>\/assets\/[^"]+\.js)"/gu;
/** A class only the program table's code carries (its upright headers). */
const TABLE_ONLY = "vertical-rl";
/** The phone widths brief 09 §3 names for the table: no overflow at either. */
const TABLE_PHONES = [360, 390];
/** The two pages that show the program table. */
const TABLE_PAGES = ["/entrenamiento", "/entrenamiento/que-programa-elegir"];
/** The table's column headers, in order, as the MX drawing has them. */
const MATRIX_HEADERS = [
  "Champion",
  "Yellow Belt",
  "Green Belt",
  "Upgrade GB to BB",
  "Black Belt",
];
/** The table in a Markdown twin: its caption, then the GFM head. */
const GFM_TABLE = `## ${MATRIX}\n\n| Nivel | Fase | ${MATRIX_HEADERS.join(" | ")} |`;
/** A covered cell in the GFM table ("No incluido" starts lowercase). */
const GFM_COVERED = /\| Incluido(?= \|)/gu;
/** The table's entry in the search index (messages: matrix_search_title). */
const MATRIX_ENTRY = "**Programas: qué fases cubre cada certificación**";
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
  // The same files as /entrenamiento's, /contacto's and /consultoria's.
  {
    path: "/entrenamiento/que-programa-elegir",
    id: "que-programa-elegir",
    photo: "hero-entrenamiento",
    wide: ["1280w", "1920w"],
  },
  {
    path: "/entrenamiento/calendario",
    id: "calendario",
    photo: "hero-contacto",
    wide: ["1280w", "1920w"],
  },
  {
    path: "/consultoria/planeacion-estrategica",
    id: "planeacion-estrategica",
    photo: "hero-consultoria",
    wide: ["1280w", "1783w"],
  },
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
            (entry.initiatorType === "img" ||
              // The hero is preloaded: it loads as its <link>'s.
              (entry.initiatorType === "link" &&
                ["avif", "webp", "jpg", "png"].includes(
                  new URL(entry.name).pathname.split(".").at(-1) ?? ""
                )))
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

/** The modalities: two photos named by the page's list, each described. */
async function expectModes(main: Locator, modes: Section | undefined) {
  const names =
    modes?.blocks.flatMap((block) =>
      block.type === "list"
        ? block.items.map((item) => plainText(item.children))
        : []
    ) ?? [];
  const items = main.locator(`#${modes?.heading.id} li`);
  await expect(items).toHaveText(names);
  const alts = await items
    .locator("img")
    .evaluateAll((images) =>
      images.map((image) => image.getAttribute("alt") ?? "")
    );
  for (const alt of alts) {
    expect(alt.length).toBeGreaterThan(10);
  }
}

/** The figures, word for word, and the table: 27 covered cells, each a dot
 * and "Incluido", never color alone (lightbox.spec.ts opens the drawing). */
async function expectFiguresAndTable(main: Locator, matrix: Locator) {
  await Promise.all(
    (content.stats.entrenamiento ?? []).map((stat) =>
      expect(main.getByText(stat.value, { exact: true })).toBeVisible()
    )
  );
  await expect(
    matrix.getByRole("cell", { name: "Incluido", exact: true })
  ).toHaveCount(27);
  await expect(matrix.getByRole("columnheader")).toHaveText(MATRIX_HEADERS);
}

/**
 * A card per program, as the MX cards: its belt's photo, "Certificación
 * Green Belt", its page's first sentence, "Entrenamiento" to its page.
 */
async function expectCards(page: Page, main: Locator) {
  await Promise.all(
    content.programs.map(async (program) => {
      const card = main.locator("li > article", {
        has: page.getByRole("heading", {
          level: 3,
          name: `Certificación ${program.name}`,
          exact: true,
        }),
      });
      await expect(card.locator("img")).toHaveAttribute("alt", BELT_PHOTO);
      await expect(card).toContainText(program.summary);
      const pill = card.getByRole("link", { name: TRAINING_PILL });
      await expect(pill).toHaveText("Entrenamiento");
      await expect(pill).toHaveAttribute(
        "href",
        `/entrenamiento/${program.slug}`
      );
    })
  );
}

test("/entrenamiento runs the hero, the call on navy, the modalities, the figures, the program table, a card per certification and the next trainings", async ({
  page,
}) => {
  const training = pageOf("entrenamiento");
  const { sections } = splitSections(training.blocks);
  const [call, modes] = sections;
  await page.setViewportSize(DESKTOP);
  await page.goto("/entrenamiento");
  await layOutAll(page);
  const main = page.getByRole("main");
  const matrix = main.getByRole("table", { name: MATRIX });
  const [figure] = content.stats.entrenamiento ?? [];
  const blocks = [
    main.getByRole("heading", { level: 1, name: training.title }),
    main.getByRole("heading", { level: 2, name: call?.heading.text }),
    main.getByRole("heading", { level: 2, name: modes?.heading.text }),
    main.getByText(figure?.label ?? "", { exact: true }),
    matrix,
    main.getByRole("button", { name: ORIGINAL }),
    main.getByRole("heading", { level: 2, name: CERTIFICATIONS }),
    ...content.programs.map((program) =>
      main.getByRole("heading", {
        level: 3,
        name: `Certificación ${program.name}`,
        exact: true,
      })
    ),
    main.getByRole("heading", { level: 2, name: UPCOMING, exact: true }),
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
  await expectModes(main, modes);
  await expectFiguresAndTable(main, matrix);
  await expectCards(page, main);

  // The next cohort, or with none announced, the call to get in touch.
  const next = main.locator("section", {
    has: page.getByRole("heading", { level: 2, name: UPCOMING, exact: true }),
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
    main.getByRole("heading", { level: 2, name: DETAILS }),
    ...sections.map((section) =>
      main.getByRole("heading", { level: 3, name: section.heading.text })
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
      DETAILS,
      NEXT_DATES,
      FORM,
      PRE_FOOTER,
    ]);
    // "Detalles de la Certificación" holds the page's sections.
    expect(
      (await main.locator("h2 ~ div h3").allTextContents()).map(squash)
    ).toEqual(
      splitSections(program.blocks).sections.map(
        (section) => section.heading.text
      )
    );
    await expect(main.getByLabel(PROGRAM_FIELD)).toHaveValue(slug);
  });
}

test("the ten pages are prerendered whole, no boundary left for a script to fill", async ({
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

test("the program table's code stays off its pages' first load", async ({
  request,
}) => {
  // It loads after the page's own (lazy-training-blocks.tsx); a `typeof`
  // its static import once kept its chunk among the preloads.
  const pages = await Promise.all(
    TABLE_PAGES.map(async (path) => {
      const html = await (await request.get(path)).text();
      const sources = [
        ...new Set(
          [...html.matchAll(FIRST_LOAD_JS)].map(
            (match) => match.groups?.src ?? ""
          )
        ),
      ];
      const code = await Promise.all(
        sources.map(async (src) => (await request.get(src)).text())
      );
      return {
        path,
        sources,
        withTable: sources.filter((_, i) => code[i]?.includes(TABLE_ONLY)),
      };
    })
  );
  for (const { path, sources, withTable } of pages) {
    expect(sources.length, path).toBeGreaterThan(1);
    expect(withTable, path).toEqual([]);
  }
});

for (const path of TABLE_PAGES) {
  for (const width of TABLE_PHONES) {
    test(`${path} at ${width} px keeps the program table whole and on screen: 27 covered cells, the headers in order`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: PHONE.height });
      await page.goto(path);
      const matrix = page.getByRole("table", { name: MATRIX });
      await expect(
        matrix.getByRole("cell", { name: "Incluido", exact: true })
      ).toHaveCount(27);
      await expect(matrix.getByRole("columnheader")).toHaveText(MATRIX_HEADERS);
      // The table itself, not the page: on /entrenamiento it sits in
      // BelowTheFold, whose content-visibility clips what would spill.
      const fits = await matrix.evaluate((table, wide) => {
        const rect = table.getBoundingClientRect();
        return (
          rect.left >= 0 &&
          rect.right <= wide &&
          [...table.querySelectorAll("th, td")].every(
            (cell) => cell.scrollWidth <= cell.clientWidth + 1
          )
        );
      }, width);
      expect(fits).toBe(true);
    });
  }
}

test("the program table reads out in both pages' Markdown twins, and the search endpoint finds it", async ({
  request,
}) => {
  const twins = await Promise.all(
    TABLE_PAGES.map(async (path) => ({
      path,
      body: await (await request.get(`${path}.md`)).text(),
    }))
  );
  for (const { path, body } of twins) {
    expect(body, path).toContain(GFM_TABLE);
    expect(body.match(GFM_COVERED)?.length, path).toBe(27);
  }
  const found = await request.get("/.well-known/search?q=matriz");
  expect(found.status()).toBe(200);
  expect(await found.text()).toContain(MATRIX_ENTRY);
});

test.describe("with JavaScript off", () => {
  it.use({ javaScriptEnabled: false });

  it("/entrenamiento shows its program table, its certifications and the next trainings", async ({
    page,
  }) => {
    await page.goto("/entrenamiento");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(main.getByRole("table", { name: MATRIX })).toBeVisible();
    await Promise.all(
      content.programs.map((program) =>
        expect(
          main.getByRole("link", {
            name: `Entrenamiento: Certificación ${program.name}`,
            exact: true,
          })
        ).toBeVisible()
      )
    );
    await expect(
      main.getByRole("heading", { level: 2, name: UPCOMING, exact: true })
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
          level: 3,
          name: splitSections(program.blocks).sections.at(-1)?.heading.text,
        })
      ).toBeVisible();
      await expect(main.getByLabel(PROGRAM_FIELD)).toHaveValue(slug);
    });
  }

  for (const id of [
    "que-programa-elegir",
    "calendario",
    "planeacion-estrategica",
  ]) {
    const { path, title, blocks } = pageOf(id);
    it(`${path} shows its title and every section`, async ({ page }) => {
      await page.goto(path);
      const main = page.getByRole("main");
      await expect(main.getByRole("heading", { level: 1 })).toHaveText(title);
      await Promise.all(
        splitSections(blocks).sections.map((section) =>
          expect(
            main.getByRole("heading", { level: 2, name: section.heading.text })
          ).toBeVisible()
        )
      );
    });
  }
});
