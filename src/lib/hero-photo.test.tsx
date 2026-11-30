import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { PhotoHero } from "@/components/sections/photo-hero";
import { heroPreloadLinks, PHONE_MEDIA } from "./hero-photo";

// What `?w=390;768&picture` and `?w=1280;1920&picture` resolve to.
const PHONE = {
  sources: {
    avif: "/assets/hero-390.avif 390w, /assets/hero-768.avif 768w",
    webp: "/assets/hero-390.webp 390w, /assets/hero-768.webp 768w",
  },
  img: { src: "/assets/hero-768.webp", w: 768, h: 340 },
};
const WIDE = {
  sources: {
    avif: "/assets/hero-1280.avif 1280w, /assets/hero-1920.avif 1920w",
    webp: "/assets/hero-1280.webp 1280w, /assets/hero-1920.webp 1920w",
  },
  img: { src: "/assets/hero-1920.webp", w: 1920, h: 850 },
};

describe("heroPreloadLinks", () => {
  it("preloads each set's AVIF for its viewports, at high priority", () => {
    expect(heroPreloadLinks({ phone: PHONE, wide: WIDE })).toEqual([
      {
        rel: "preload",
        as: "image",
        type: "image/avif",
        media: PHONE_MEDIA,
        imageSrcSet: PHONE.sources.avif,
        imageSizes: "100vw",
        fetchPriority: "high",
      },
      {
        rel: "preload",
        as: "image",
        type: "image/avif",
        media: "(min-width: 768px)",
        imageSrcSet: WIDE.sources.avif,
        imageSizes: "100vw",
        fetchPriority: "high",
      },
    ]);
  });
});

describe("a hero's phone set", () => {
  it("comes first in the picture, for phones, with the same sizes", () => {
    const html = renderToStaticMarkup(
      <ResponsiveImage
        alt="Un alpinista"
        phone={PHONE}
        priority
        sizes="100vw"
        source={WIDE}
      />
    );
    const phoneAt = html.indexOf(PHONE.sources.avif);
    expect(phoneAt).toBeGreaterThan(-1);
    expect(phoneAt).toBeLessThan(html.indexOf(WIDE.sources.avif));
    expect(html).toContain(
      `<source media="${PHONE_MEDIA}" sizes="100vw" srcSet="${PHONE.sources.avif}" type="image/avif"/>`
    );
    expect(html).toContain('fetchPriority="high"');
  });

  it("reaches the hero's photo through PhotoHero", () => {
    const html = renderToStaticMarkup(
      <PhotoHero
        image={{ alt: "Un alpinista", phone: PHONE, source: WIDE }}
        title="Quiénes somos"
      />
    );
    expect(html).toContain(`srcSet="${PHONE.sources.avif}"`);
    expect(html).toContain(`srcSet="${WIDE.sources.avif}"`);
  });
});
