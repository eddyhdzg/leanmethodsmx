import { describe, expect, it } from "vitest";
import { parseMarkdown, plainText } from "./markdown";
import { readContent } from "./read-content";
import {
  blocksText,
  listStats,
  openingParagraph,
  paragraphs,
  splitSections,
} from "./sections";

const blocks = (source: string) => parseMarkdown(source).blocks;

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
    expect(blocksText(lead)).toBe("La entrada.");
    expect(sections.map((s) => s.heading.id)).toEqual([
      "nuestras-raices",
      "la-solucion",
    ]);
    expect(sections[1]?.blocks).toHaveLength(5);
  });

  it("cuts a section again at ### into its parts", () => {
    const solution = splitSections(PAGE).sections[1]?.blocks ?? [];
    const { lead, sections: parts } = splitSections(solution, 3);
    expect(blocksText(lead)).toBe("Su texto.");
    expect(parts.map((p) => [p.heading.text, blocksText(p.blocks)])).toEqual([
      ["Tu gente", "Aportan los conocimientos."],
      ["Nuestro equipo", "Aportamos experiencia."],
    ]);
  });

  it("is all lead without a heading of that depth", () => {
    const { lead, sections } = splitSections(blocks("Uno.\n\nDos."));
    expect(sections).toEqual([]);
    expect(paragraphs(lead)).toHaveLength(2);
  });
});

describe("openingParagraph", () => {
  it("takes the section's first paragraph as its statement", () => {
    const roots = splitSections(PAGE).sections[0]?.blocks ?? [];
    const { opening, rest } = openingParagraph(roots);
    expect(plainText(opening ?? [])).toBe("La declaración.");
    expect(blocksText(rest)).toBe("El cuerpo, con un enlace.");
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

describe("the pages laid out by section (content/es)", () => {
  const content = readContent();
  const ids = (id: string) =>
    splitSections(
      content.pages.find((p) => p.id === id && p.locale === "es")?.blocks ?? []
    ).sections.map((s) => s.heading.id);

  // The ids each layout looks up (quienes-somos-page.tsx,
  // consultoria-page.tsx). A renamed heading would leave its styled block
  // and fall to the plain bands at the end; an added one just lands there.
  it("keep the headings their layouts place", () => {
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
        "lean-six-sigma",
        "todo-es-posible",
      ])
    );
  });
});
