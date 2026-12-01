import { describe, expect, it, it as test } from "vitest";
import type { Block } from "./markdown";
import { parseMarkdown, plainText } from "./markdown";
import { readContent } from "./read-content";
import {
  listStats,
  openingParagraph,
  splitSections,
  takeParagraphs,
} from "./sections";

const blocks = (source: string) => parseMarkdown(source).blocks;

/** The words of paragraphs and headings, for comparing. */
const text = (list: Block[]) =>
  list
    .flatMap((block) =>
      block.type === "list" ? [] : [plainText(block.children)]
    )
    .join(" ");

const PAGE = blocks(
  [
    "La entrada.",
    "",
    "## Nuestras raíces",
    "",
    "La declaración.",
    "",
    "El cuerpo, con un [enlace](/contacto).",
    "",
    "## La solución",
    "",
    "Su texto.",
    "",
    "### Tu gente",
    "",
    "Aportan los conocimientos.",
    "",
    "### Nuestro equipo",
    "",
    "Aportamos experiencia.",
  ].join("\n")
);

describe("splitSections", () => {
  it("keeps the lead, then each ## with the blocks under it", () => {
    const { lead, sections } = splitSections(PAGE);
    expect(text(lead)).toBe("La entrada.");
    expect(sections.map((s) => s.heading.id)).toEqual([
      "nuestras-raices",
      "la-solucion",
    ]);
    expect(sections[1]?.blocks).toHaveLength(5);
  });

  it("cuts a section again at ### into its parts", () => {
    const solution = splitSections(PAGE).sections[1]?.blocks ?? [];
    const { lead, sections: parts } = splitSections(solution, 3);
    expect(text(lead)).toBe("Su texto.");
    expect(parts.map((p) => [p.heading.text, text(p.blocks)])).toEqual([
      ["Tu gente", "Aportan los conocimientos."],
      ["Nuestro equipo", "Aportamos experiencia."],
    ]);
  });

  it("is all lead without a heading of that depth", () => {
    const { lead, sections } = splitSections(blocks("Uno.\n\nDos."));
    expect(sections).toEqual([]);
    expect(lead).toHaveLength(2);
  });
});

describe("takeParagraphs", () => {
  it("takes a hero's lines and keeps whatever else the lead holds", () => {
    const lead = blocks("Subtítulo.\n\nLema.\n\nOtra línea.\n\n- Un punto");
    const { taken, rest } = takeParagraphs(lead, 2);
    expect(taken.map((nodes) => plainText(nodes))).toEqual([
      "Subtítulo.",
      "Lema.",
    ]);
    expect(rest.map((block) => block.type)).toEqual(["paragraph", "list"]);
    expect(text(rest)).toBe("Otra línea.");
  });
});

describe("openingParagraph", () => {
  it("takes the section's first paragraph as its statement", () => {
    const roots = splitSections(PAGE).sections[0]?.blocks ?? [];
    const { opening, rest } = openingParagraph(roots);
    expect(plainText(opening ?? [])).toBe("La declaración.");
    expect(text(rest)).toBe("El cuerpo, con un enlace.");
  });

  it("finds none when a list opens the section", () => {
    const list = blocks("- Alinear\n- Diseñar");
    expect(openingParagraph(list)).toEqual({ opening: null, rest: list });
  });
});

describe("listStats", () => {
  it("reads a list of bold figures as numerals and labels", () => {
    expect(
      listStats(blocks("- **1,500+** participantes\n- **300+** empresas"))
    ).toEqual([
      { value: "1,500+", label: "participantes" },
      { value: "300+", label: "empresas" },
    ]);
  });

  it("is null for an item without its figure, or text beside the list", () => {
    expect(listStats(blocks("- **1,500+** participantes\n- empresas"))).toBe(
      null
    );
    expect(listStats(blocks("- **300+**"))).toBe(null);
    expect(listStats(blocks("Intro.\n\n- **300+** empresas"))).toBe(null);
    expect(listStats([])).toBe(null);
  });
});

describe.each(["es", "en"])(
  "the pages laid out by section (content/%s)",
  (locale) => {
    const content = readContent();
    const ids = (id: string) =>
      splitSections(
        content.pages.find((p) => p.id === id && p.locale === locale)?.blocks ??
          []
      ).sections.map((s) => s.heading.id);

    // The ids each layout looks up (quienes-somos-page.tsx,
    // consultoria-page.tsx), the same in both languages (content/sources.json).
    // A renamed heading would leave its styled block and fall to the plain
    // bands at the end; an added one just lands there.
    test("keep the headings their layouts place", () => {
      expect(ids("quienes-somos")).toEqual(
        expect.arrayContaining([
          "nuestras-raices",
          "nuestra-trayectoria",
          "la-solucion-esta-dentro-de-su-empresa",
          "nuestros-principios-basicos",
          "presencia-global-con-un-impacto-local",
          "mensaje-del-director",
        ])
      );
      expect(ids("consultoria")).toEqual(
        expect.arrayContaining([
          "cada-problema-requiere-una-solucion-a-la-medida",
          "planeacion-estrategica",
          "innovacion-y-diseno",
          "todo-es-posible",
        ])
      );
      // Brief 09 C3: the home's Lean Six Sigma block is not on the MX page.
      expect(ids("consultoria")).not.toContain("lean-six-sigma");
      // training-page.tsx and choose-program-page.tsx.
      expect(ids("entrenamiento")).toEqual(
        expect.arrayContaining([
          "conviertete-en-un-profesionista-de-alto-valor",
          "modalidades",
        ])
      );
      expect(ids("que-programa-elegir")[0]).toBe("programas");
    });
  }
);
