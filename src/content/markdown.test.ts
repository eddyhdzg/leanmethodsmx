import { describe, expect, it } from "vitest";

import {
  linkTargets,
  parseInline,
  parseMarkdown,
  plainText,
  sectionTitles,
  slugify,
} from "./markdown";

/** The tree without its React keys, to compare shapes. */
function shape(value: unknown): unknown {
  return JSON.parse(
    JSON.stringify(value, (name, inner: unknown) =>
      name === "key" ? undefined : inner
    )
  );
}

describe("parseMarkdown", () => {
  it("reads headings, paragraphs and nested lists", () => {
    const { blocks, issues } = parseMarkdown(
      [
        "Intro line one",
        "continues here.",
        "",
        "## Contenidos por módulo",
        "",
        "- Módulo Lean",
        "  - Desperdicio y valor",
        "  - Control visual (5S)",
        "- Módulo Control",
        "",
        "1. Primero",
        "2. Segundo",
      ].join("\n")
    );
    expect(issues).toEqual([]);
    expect(shape(blocks)).toEqual([
      {
        type: "paragraph",
        children: [{ type: "text", value: "Intro line one continues here." }],
      },
      {
        type: "heading",
        depth: 2,
        id: "contenidos-por-modulo",
        text: "Contenidos por módulo",
        children: [{ type: "text", value: "Contenidos por módulo" }],
      },
      {
        type: "list",
        ordered: false,
        items: [
          {
            children: [{ type: "text", value: "Módulo Lean" }],
            items: [
              {
                children: [{ type: "text", value: "Desperdicio y valor" }],
                items: [],
              },
              {
                children: [{ type: "text", value: "Control visual (5S)" }],
                items: [],
              },
            ],
          },
          { children: [{ type: "text", value: "Módulo Control" }], items: [] },
        ],
      },
      {
        type: "list",
        ordered: true,
        items: [
          { children: [{ type: "text", value: "Primero" }], items: [] },
          { children: [{ type: "text", value: "Segundo" }], items: [] },
        ],
      },
    ]);
  });

  it("anchors headings with unique ids", () => {
    const { blocks } = parseMarkdown(
      "## Mensaje del director\n\n## Mensaje del director"
    );
    expect(
      blocks.map((block) => (block.type === "heading" ? block.id : ""))
    ).toEqual(["mensaje-del-director", "mensaje-del-director-2"]);
  });

  it("rejects shortcodes, raw HTML and an h1, naming the line", () => {
    const { issues } = parseMarkdown(
      [
        "Texto",
        "[fusion_text]Hola[/fusion_text]",
        "<div>x</div>",
        "# Título",
      ].join("\n"),
      5
    );
    expect(issues.map((issue) => issue.line)).toEqual([6, 7, 8]);
    expect(issues[0]?.message).toContain("shortcode");
    expect(issues[2]?.message).toContain("##");
  });

  it("flags a link that is not http(s), mailto, tel or a site path", () => {
    const { issues } = parseMarkdown("[x](javascript:alert(1))");
    expect(issues).toHaveLength(1);
  });

  it("lists the section titles and link targets", () => {
    const { blocks } = parseMarkdown(
      "Ver [planes](/entrenamiento).\n\n## Uno\n\n- [Correo](mailto:hola@example.com)\n\n## Dos"
    );
    expect(sectionTitles(blocks)).toEqual(["Uno", "Dos"]);
    expect(linkTargets(blocks)).toEqual([
      "/entrenamiento",
      "mailto:hola@example.com",
    ]);
  });
});

describe("parseInline", () => {
  it("reads bold, italics and links, leaving stray markers as text", () => {
    expect(
      shape(
        parseInline(
          "**Lean** y *Six Sigma* en [LMG](https://www.leanmethods.com) 5 * 3"
        )
      )
    ).toEqual([
      { type: "strong", children: [{ type: "text", value: "Lean" }] },
      { type: "text", value: " y " },
      { type: "em", children: [{ type: "text", value: "Six Sigma" }] },
      { type: "text", value: " en " },
      {
        type: "link",
        href: "https://www.leanmethods.com",
        children: [{ type: "text", value: "LMG" }],
      },
      { type: "text", value: " 5 * 3" },
    ]);
  });

  it("gives the plain words back", () => {
    expect(
      plainText(
        parseInline("**1,500+** participantes en [LMG](/quienes-somos)")
      )
    ).toBe("1,500+ participantes en LMG");
  });
});

describe("keys", () => {
  it("are unique among siblings and stable", () => {
    const source = "**a** b [c](/contacto)\n\n- uno\n- dos\n  continúa";
    const first = parseMarkdown(source).blocks;
    expect(parseMarkdown(source).blocks).toEqual(first);
    const keys = (nodes: { key: string }[]) => nodes.map((node) => node.key);
    const [paragraph, list] = first;
    expect(paragraph?.type === "paragraph" && keys(paragraph.children)).toEqual(
      ["1:0", "1:5", "1:8"]
    );
    expect(list?.type === "list" && keys(list.items)).toEqual(["i3", "i4"]);
  });
});

describe("slugify", () => {
  it("strips accents and punctuation", () => {
    expect(slugify("¿Qué programa elegir?")).toBe("que-programa-elegir");
    expect(slugify("Casos de éxito")).toBe("casos-de-exito");
  });
});
