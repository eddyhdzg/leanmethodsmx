import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

// The rules for a page whose LCP is a photo hero (src/lib/hero-photo.ts):
// the photo is preloaded once per set, each preload the twin of its
// <source>, so it downloads once; and a 390 px phone never downloads more
// than 600 KB of images. Its LCP and priority: page-layouts.spec.ts and
// quienes-somos-consultoria.spec.ts.

const PAGES = ["/", "/contacto", "/quienes-somos", "/consultoria"];
const PHONE = { width: 390, height: 844 };
/** A hero's photo, either set, any width. */
const HERO_FILE = /\/assets\/hero-[\w-]+\.(?:avif|webp)$/u;
/** The method icons' sprite, and the name under its first icon. */
const SPRITE_FILE = /\/assets\/method-icons-[\w-]+\.svg$/u;
const FIRST_METHOD = "Pensamiento estratégico";

/**
 * For each image preload, whether its srcset, sizes and priority match the
 * hero's <source> for the same viewports (the phone set has `media`; the
 * wide one is the source without it).
 */
function preloadsMatchSources(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('link[rel="preload"][as="image"]')].map(
      (link) => {
        const media = link.getAttribute("media") ?? "";
        const picture = document
          .querySelector('main img[fetchpriority="high"]')
          ?.closest("picture");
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

/** Each hero's widths, as literals: 390 and 768 px for a phone, then up
 * to the source's own for wider screens (src/routes/index.tsx, contacto.tsx). */
const HERO_WIDTHS: Record<string, { phone: string[]; wide: string[] }> = {
  "/": { phone: ["390w", "768w"], wide: ["1280w", "1600w"] },
  "/contacto": { phone: ["390w", "768w"], wide: ["1280w", "1920w"] },
};
const WIDTH = /\s(?<width>\d+w)$/u;

for (const [path, widths] of Object.entries(HERO_WIDTHS)) {
  test(`${path}: its hero's AVIF sets are ${widths.phone.join(" and ")} on a phone, ${widths.wide.join(" and ")} wider`, async ({
    page,
  }) => {
    await page.goto(path);
    const sets = await page.evaluate(() => {
      const picture = document
        .querySelector('main img[fetchpriority="high"]')
        ?.closest("picture");
      return [
        ...(picture?.querySelectorAll('source[type="image/avif"]') ?? []),
      ].map((source) => ({
        phone: source.hasAttribute("media"),
        srcset: source.getAttribute("srcset") ?? "",
      }));
    });
    const widthsOf = (srcset: string) =>
      srcset
        .split(",")
        .map((candidate) => WIDTH.exec(candidate.trim())?.groups?.width);
    expect(sets.map((set) => set.phone)).toEqual([true, false]);
    expect(widthsOf(sets[0]?.srcset ?? "")).toEqual(widths.phone);
    expect(widthsOf(sets[1]?.srcset ?? "")).toEqual(widths.wide);
  });
}

for (const path of PAGES) {
  test(`${path}: its hero is preloaded per set, as its <source>, and fetched once`, async ({
    page,
  }) => {
    const heroes: string[] = [];
    page.on("request", (request) => {
      if (HERO_FILE.test(request.url())) {
        heroes.push(request.url());
      }
    });
    await page.goto(path);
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
      await phone.getByText(FIRST_METHOD).scrollIntoViewIfNeeded();
      await (await sprite).finished();
    }
    await phone.waitForLoadState("networkidle");
    // The photos (<img> and <source> load as "img", the preloaded hero as
    // its <link>'s) and the icon sprite, which a <use> names with the
    // symbol's #fragment.
    const bytes = await phone.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .filter(
          (entry) =>
            entry instanceof PerformanceResourceTiming &&
            (entry.initiatorType === "img" ||
              (entry.initiatorType === "link" &&
                ["avif", "webp", "jpg", "png"].includes(
                  new URL(entry.name).pathname.split(".").at(-1) ?? ""
                )) ||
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
}
