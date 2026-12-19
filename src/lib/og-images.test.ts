import type { MetaHTMLAttributes } from "react";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseBuildEnv, siteFor } from "@/lib/build-env";
import { pageHead } from "@/lib/seo/head";
import { decodeEntities, readOgMeta, wrap } from "../../scripts/og-images.ts";

// scripts/og-images.ts draws each page's 1200x630 card at the end of the
// build, from the og: tags it reads back out of the prerendered HTML. A tag
// it misreads is a page without a card; an entity it leaves encoded is
// printed on the card. These cover the parts that need no fonts and no
// sharp: the tag reader, its entity decoding and the title's line wrap.

const production = siteFor(parseBuildEnv({}));
const ORIGIN = "https://example.com";

/**
 * A stand-in for the title font, 40 px a character: 26 characters fill the
 * script's 1040 px line (the 1200 px card less an 80 px margin each side).
 */
const measure = (text: string) => text.length * 40;

/** A title that takes three lines at 26 characters a line. */
const WORDS = "Lean Six Sigma Green Belt para equipos de mejora continua".split(
  " "
);

/** A head entry the card script reads: an og: property with its content. */
const OgTag = z.object({
  property: z.string().startsWith("og:"),
  content: z.string(),
});

/**
 * Meta tags as the prerender writes them: TanStack's HeadContent spreads
 * each onto a <meta>, and React serializes it.
 */
function renderMeta(tags: MetaHTMLAttributes<HTMLMetaElement>[]): string {
  return renderToStaticMarkup(
    createElement(
      Fragment,
      null,
      ...tags.map((tag) => createElement("meta", tag))
    )
  );
}

describe("decodeEntities", () => {
  it("decodes each entity React writes in an attribute, and the decimal apostrophe", () => {
    for (const [entity, char] of Object.entries({
      "&amp;": "&",
      "&quot;": '"',
      "&#x27;": "'",
      "&#39;": "'",
      "&lt;": "<",
      "&gt;": ">",
    })) {
      expect(decodeEntities(`Lean ${entity} Six`), entity).toBe(
        `Lean ${char} Six`
      );
    }
  });

  it("leaves an entity it does not know, and a bare ampersand, as written", () => {
    expect(decodeEntities("Caf&eacute; &#233;&nbsp;hoy")).toBe(
      "Caf&eacute; &#233;&nbsp;hoy"
    );
    expect(decodeEntities("Lean & Six Sigma &amp")).toBe(
      "Lean & Six Sigma &amp"
    );
  });

  it("decodes a double-encoded &amp;amp; once, so a title that shows an entity keeps it", () => {
    expect(decodeEntities("&amp;amp;")).toBe("&amp;");
    expect(decodeEntities("Escribe &amp;lt;b&amp;gt;")).toBe(
      "Escribe &lt;b&gt;"
    );
  });
});

describe("readOgMeta", () => {
  it("reads og: properties whichever attribute comes first", () => {
    const html = [
      '<meta property="og:title" content="Green Belt"/>',
      `<meta content="${ORIGIN}/og/green-belt.png" property="og:image">`,
    ].join("\n");
    expect(readOgMeta(html)).toEqual(
      new Map([
        ["og:title", "Green Belt"],
        ["og:image", `${ORIGIN}/og/green-belt.png`],
      ])
    );
  });

  it("ignores meta that is not an og: property", () => {
    const html = [
      '<meta charset="utf-8"/>',
      '<meta name="description" content="Certificación Green Belt."/>',
      '<meta name="twitter:title" content="Green Belt"/>',
      '<meta property="twitter:image" content="https://example.com/x.png"/>',
      // pageHead writes og: tags with `property`; a `name` one is not read.
      '<meta name="og:title" content="Escrito con name"/>',
      '<meta property="og:type" content="website"/>',
    ].join("\n");
    expect(readOgMeta(html)).toEqual(new Map([["og:type", "website"]]));
  });

  it("decodes the entities in content", () => {
    const html =
      '<meta property="og:title" content="Contacto &amp; &quot;dudas&quot;"/>';
    expect(readOgMeta(html).get("og:title")).toBe('Contacto & "dudas"');
  });

  it("skips an og: tag without content", () => {
    const html = [
      '<meta property="og:image"/>',
      '<meta property="og:title" content="Green Belt"/>',
    ].join("\n");
    expect(readOgMeta(html)).toEqual(new Map([["og:title", "Green Belt"]]));
  });

  it("reads back every og: tag a page's head renders, through React's escaping", () => {
    const title = `Ventas & "Lean" <B2B> d'Ana`;
    const head = pageHead(
      { path: "/contacto", locale: "es", title, description: "Escríbenos." },
      production
    );
    // The document title is a <title>, not a <meta>.
    const html = renderMeta(
      head.meta.filter((tag) => tag.content !== undefined)
    );
    // React escapes the quotes, so the title cannot appear as written.
    expect(html).not.toContain(title);
    const written = new Map<string, string>();
    for (const tag of head.meta) {
      const og = OgTag.safeParse(tag);
      if (og.success) {
        written.set(og.data.property, og.data.content);
      }
    }
    const meta = readOgMeta(html);
    expect(meta).toEqual(written);
    // The card is drawn from these three, the title exactly as the page has it.
    expect([...meta.keys()]).toEqual(
      expect.arrayContaining(["og:title", "og:image", "og:url"])
    );
    expect(meta.get("og:title")).toBe(title);
  });
});

describe("wrap", () => {
  it("fills each line greedily, up to and including the 1040 px limit", () => {
    expect(wrap(WORDS, measure, 3)).toEqual([
      "Lean Six Sigma Green Belt",
      "para equipos de mejora",
      "continua",
    ]);
    // 26 characters, the joining space counted, are exactly 1040 px: one line.
    expect(wrap(["x".repeat(12), "y".repeat(13)], measure, 3)).toEqual([
      `${"x".repeat(12)} ${"y".repeat(13)}`,
    ]);
    // One more is 1080 px: the word starts the next line.
    expect(wrap(["x".repeat(12), "y".repeat(14)], measure, 3)).toEqual([
      "x".repeat(12),
      "y".repeat(14),
    ]);
  });

  it("returns null once the words need more lines than allowed", () => {
    expect(wrap(WORDS, measure, 2)).toBeNull();
    // Each word fills a line, so five words take five lines.
    const full = Array.from({ length: 5 }, () => "x".repeat(26));
    expect(wrap(full, measure, 3)).toBeNull();
    // Without a cap (the smallest size's fallback) every line comes back.
    expect(wrap(full, measure, Number.POSITIVE_INFINITY)).toEqual(full);
  });

  it("keeps a word wider than the line on a line of its own, unbroken", () => {
    // 30 characters are 1200 px, wider than the 1040 px line.
    const long = "x".repeat(30);
    expect(wrap(["Six", long, "Sigma"], measure, 3)).toEqual([
      "Six",
      long,
      "Sigma",
    ]);
    // A line's first word is never measured, so even alone it is kept.
    expect(wrap([long], measure, 1)).toEqual([long]);
  });
});
