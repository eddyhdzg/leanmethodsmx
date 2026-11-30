import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LogoStrip } from "./logo-strip";
import { ResponsiveImage } from "./responsive-image";

// What `import photo from "./aula.jpg?w=640;1280&picture"` resolves to.
const PHOTO = {
  sources: {
    avif: "/assets/aula-640.avif 640w, /assets/aula-1280.avif 1280w",
    webp: "/assets/aula-640.webp 640w, /assets/aula-1280.webp 1280w",
  },
  img: { src: "/assets/aula-1280.webp", w: 1280, h: 720 },
};

describe("ResponsiveImage", () => {
  it("offers AVIF, then WebP, at the intrinsic size, lazily", () => {
    const html = renderToStaticMarkup(
      <ResponsiveImage alt="Un aula" sizes="100vw" source={PHOTO} />
    );
    expect(html.indexOf('type="image/avif"')).toBeLessThan(
      html.indexOf('type="image/webp"')
    );
    expect(html).toContain(`srcSet="${PHOTO.sources.avif}"`);
    for (const attribute of [
      'alt="Un aula"',
      'width="1280"',
      'height="720"',
      'loading="lazy"',
      'decoding="async"',
    ]) {
      expect(html).toContain(attribute);
    }
    expect(html).not.toContain("fetchPriority");
  });

  it("loads the LCP image eagerly, at high priority", () => {
    const html = renderToStaticMarkup(
      <ResponsiveImage alt="Un aula" priority source={PHOTO} />
    );
    expect(html).toContain('fetchPriority="high"');
    expect(html).toContain('loading="eager"');
    // Decoded with the frame that first paints it.
    expect(html).toContain('decoding="sync"');
  });

  it("loads an image above the fold that is not the LCP eagerly, at low priority", () => {
    const html = renderToStaticMarkup(
      <ResponsiveImage alt="Un aula" eager source={PHOTO} />
    );
    expect(html).toContain('loading="eager"');
    expect(html).toContain('fetchPriority="low"');
    expect(html).toContain('decoding="async"');
  });
});

describe("LogoStrip", () => {
  it("names the list and every logo", () => {
    const html = renderToStaticMarkup(
      <LogoStrip label="Clientes" logos={[{ name: "Acme", source: PHOTO }]} />
    );
    expect(html).toContain('aria-label="Clientes"');
    expect(html).toContain('alt="Acme"');
  });
});
