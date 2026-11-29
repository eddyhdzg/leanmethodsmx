import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { greenBelt } from "@/content/fixtures";
import { LogoStrip } from "./logo-strip";
import { ProgramCard } from "./program-card";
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
  });
});

describe("ProgramCard", () => {
  it("shows the name, the hours and the modalities in Spanish", () => {
    const html = renderToStaticMarkup(<ProgramCard program={greenBelt} />);
    expect(html).toContain("Green Belt</h3>");
    expect(html).toContain("54 horas");
    expect(html).toContain("En línea");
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
