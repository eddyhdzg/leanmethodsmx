import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@/content/markdown";
import { splitSections } from "@/content/sections";
import { draw } from "../../../test/stub-page";
import {
  BelowTheFold,
  ColumnMarkdown,
  ExtraLead,
  OtherSections,
  StatementSection,
} from "./page-sections";

/** `lines` as a page's Markdown, a blank line between each two. */
const blocks = (...lines: string[]) => parseMarkdown(lines.join("\n\n")).blocks;

/** What takes the margins off a column's first and last blocks. */
const COLUMN = ["[&>:first-child]:mt-0", "[&>:last-child]:mb-0"];

const classes = (node: Element | null | undefined) =>
  node?.getAttribute("class")?.split(" ") ?? [];
const texts = (nodes: Iterable<Node> = []) =>
  [...nodes].map((node) => node.textContent);

describe("ColumnMarkdown", () => {
  it("lines up with the column beside it, in the caller's classes too", async () => {
    const page = await draw(
      <ColumnMarkdown blocks={blocks("Uno.", "Dos.")} className="max-w-3xl" />
    );
    const column = page.querySelector("div");
    expect(texts(column?.childNodes)).toEqual(["Uno.", "Dos."]);
    expect(classes(column)).toEqual(
      expect.arrayContaining([...COLUMN, "max-w-3xl"])
    );
  });
});

describe("ExtraLead", () => {
  it("draws nothing for a lead the hero shows whole", async () => {
    const page = await draw(<ExtraLead blocks={[]} />);
    expect(page.childNodes).toHaveLength(0);
  });

  it("shows every block the hero left out", async () => {
    const page = await draw(
      <ExtraLead blocks={blocks("Un párrafo más.", "- Uno\n- Dos")} />
    );
    expect(texts(page.querySelectorAll("p"))).toEqual(["Un párrafo más."]);
    expect(texts(page.querySelectorAll("li"))).toEqual(["Uno", "Dos"]);
  });
});

describe("BelowTheFold", () => {
  it("holds its children's height until the visitor nears them", async () => {
    const page = await draw(
      <BelowTheFold height={700}>
        <p>Más abajo.</p>
      </BelowTheFold>
    );
    const box = page.querySelector("div");
    expect(texts(box?.childNodes)).toEqual(["Más abajo."]);
    expect(classes(box)).toEqual(["[content-visibility:auto]"]);
    expect(box?.style.containIntrinsicSize).toBe("auto 700px");
  });
});

describe("StatementSection", () => {
  /** The first section of `lines`, with an icon and a diagram. */
  async function drawSection(...lines: string[]) {
    const [section] = splitSections(blocks(...lines)).sections;
    if (!section) {
      throw new Error("Expected a ## heading");
    }
    const page = await draw(
      <StatementSection icon={<b>El ícono</b>} section={section}>
        <figure>El diagrama</figure>
      </StatementSection>
    );
    // The container, its two columns, and the Markdown in the second.
    const [, left, right, markdown] = page.querySelectorAll("div");
    return { left, markdown, page, right };
  }

  it("states its first paragraph, with the rest and its children beside it", async () => {
    const { left, markdown, page, right } = await drawSection(
      "## Nuestras raíces",
      "La **declaración**.",
      "El cuerpo.",
      "- Un punto"
    );
    expect(page.querySelector("section")?.getAttribute("id")).toBe(
      "nuestras-raices"
    );
    expect(page.querySelector("h2")?.textContent).toBe("Nuestras raíces");
    expect(texts(left?.childNodes)).toEqual([
      "El ícono",
      "Nuestras raíces",
      "La declaración.",
    ]);
    expect(texts(right?.childNodes)).toEqual([
      "El cuerpo.Un punto",
      "El diagrama",
    ]);
    expect(classes(markdown)).toEqual(expect.arrayContaining(COLUMN));
  });

  it("states nothing when it opens with a list, and keeps the list", async () => {
    const { left, right } = await drawSection(
      "## La solución",
      "- Un punto",
      "Fin."
    );
    expect(texts(left?.childNodes)).toEqual(["El ícono", "La solución"]);
    expect(texts(right?.childNodes)).toEqual(["Un puntoFin.", "El diagrama"]);
  });
});

describe("OtherSections", () => {
  it("shows each section as a band of its own, in order", async () => {
    const { sections } = splitSections(
      blocks("## Nuestras raíces", "El origen.", "## La solución", "- Un punto")
    );
    const page = await draw(<OtherSections sections={sections} />);
    const bands = [...page.querySelectorAll("section")].map((band) => {
      const title = band.querySelector("h2");
      // The title, then the section's Markdown.
      return [
        band.getAttribute("id"),
        ...texts(title?.parentElement?.childNodes),
      ];
    });
    expect(bands).toEqual([
      ["nuestras-raices", "Nuestras raíces", "El origen."],
      ["la-solucion", "La solución", "Un punto"],
    ]);
    expect(texts(page.querySelectorAll("li"))).toEqual(["Un punto"]);
  });
});
