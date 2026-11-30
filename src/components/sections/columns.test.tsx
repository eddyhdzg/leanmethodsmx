import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FlowSteps } from "./flow-steps";
import { ImageText } from "./image-text";
import { SplitStatement } from "./split-statement";
import { StatRow } from "./stat-row";

// What `import photo from "./foto.jpg?w=640;1280&picture"` resolves to.
const PHOTO = {
  sources: {
    avif: "/assets/foto-640.avif 640w, /assets/foto-1280.avif 1280w",
    webp: "/assets/foto-640.webp 640w, /assets/foto-1280.webp 1280w",
  },
  img: { src: "/assets/foto-1280.webp", w: 1280, h: 720 },
};

const CLASS_ATTRIBUTE = /class="(?<names>[^"]*)"/u;

const html = (node: ReactNode) => renderToStaticMarkup(node);

/** The classes of the first `<tag ...>` whose attributes include `attribute`. */
function classesOf(markup: string, tag: string, attribute = ""): string[] {
  const opening =
    markup
      .split(`<${tag} `)
      .slice(1)
      .map((rest) => rest.slice(0, rest.indexOf(">")))
      .find((attributes) => attributes.includes(attribute)) ?? "";
  return opening.match(CLASS_ATTRIBUTE)?.groups?.names?.split(" ") ?? [];
}

describe("SplitStatement", () => {
  const out = html(
    <SplitStatement
      id="nuestras-raices"
      statement="Nuestro enfoque colaborativo."
      title="Nuestras raíces"
    >
      <p>El cuerpo.</p>
    </SplitStatement>
  );

  it("anchors the section and titles it in navy light caps", () => {
    expect(out).toContain(
      '<section class="py-16 md:py-24" id="nuestras-raices"'
    );
    expect(classesOf(out, "h2")).toEqual(
      expect.arrayContaining(["font-title-caps", "text-primary"])
    );
  });

  it("sets the statement in large blue type, the body in gray beside it", () => {
    expect(classesOf(out, "p", "font-statement")).toContain("text-statement");
    expect(out.indexOf("Nuestro enfoque")).toBeLessThan(
      out.indexOf("El cuerpo.")
    );
    expect(classesOf(out, "div", "text-muted-foreground")).toEqual([
      "text-muted-foreground",
    ]);
  });
});

describe("ImageText", () => {
  const band = (reverse?: boolean) =>
    html(
      <ImageText
        id="lean-six-sigma"
        image={{
          alt: "Una mujer presenta gráficas",
          className: "aspect-[2/1] object-top",
          source: PHOTO,
        }}
        reverse={reverse}
        statement="Modelo sistemático."
        title="Lean Six Sigma"
      >
        <p>Brindamos consultoría.</p>
      </ImageText>
    );

  it("leads with the h2, and shows the photo first, lazily, cropped", () => {
    const out = band();
    expect(out.indexOf("Lean Six Sigma</h2>")).toBeLessThan(
      out.indexOf("<picture>")
    );
    expect(out).toContain('alt="Una mujer presenta gráficas"');
    expect(out).toContain('loading="lazy"');
    expect(classesOf(out, "img")).toEqual(
      expect.arrayContaining(["w-full", "aspect-[2/1]", "object-top"])
    );
    expect(classesOf(out, "div", "order-first")).not.toContain("md:order-last");
  });

  it("moves the photo to the right on wide screens when reversed", () => {
    expect(classesOf(band(true), "div", "order-first")).toContain(
      "md:order-last"
    );
  });
});

describe("StatRow", () => {
  const stat = (n: number) => ({ label: `Etiqueta ${n}`, value: `${n}+` });

  it("spreads four figures over one wide row, keeps two in two halves", () => {
    const four = html(<StatRow stats={[1, 2, 3, 4].map(stat)} />);
    const two = html(<StatRow stats={[1, 2].map(stat)} />);
    expect(classesOf(four, "dl")).toContain("md:grid-cols-4");
    expect(classesOf(two, "dl")).not.toContain("md:grid-cols-4");
    expect(classesOf(two, "dl")).toContain("grid-cols-2");
  });
});

describe("FlowSteps", () => {
  it("is a row only from 1024 px, and its cards fill a phone", () => {
    const out = html(
      <FlowSteps
        steps={[
          { title: "Tu gente", body: "Aportan los conocimientos." },
          { title: "Nuestro equipo", body: "Aportamos experiencia." },
        ]}
      />
    );
    expect(classesOf(out, "ol")).toContain("lg:flex-row");
    expect(classesOf(out, "ol")).not.toContain("md:flex-row");
    const card = classesOf(out, "div", "shadow-xl");
    expect(card).toEqual(expect.arrayContaining(["w-full", "max-w-sm"]));
  });
});
