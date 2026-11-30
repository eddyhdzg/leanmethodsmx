import { describe, expect, it } from "vitest";
import { ENGLISH_PATHS } from "@/i18n/url-patterns";
import { ContentError, hasContactData, loadContent } from "./load";
import { readContent, readContentFiles } from "./read-content";
import { SourcesSchema } from "./schema";

const PROGRAM_HOURS = /^content\/programs\.json \[2\]\.hours: /u;
const CONTACTO_PRIVATE =
  /^content\/es\/contacto\.md:\d+: an email address or phone number/u;
const CONTACTO_SHORTCODE = /^content\/es\/contacto\.md:\d+: .*shortcode/u;

/** One committed file's text (the test fails loudly if it moved). */
function text(files: Record<string, string>, path: string): string {
  const value = files[path];
  if (value === undefined) {
    throw new Error(`${path} is not in content/`);
  }
  return value;
}

/** The problems a broken copy of the committed content reports. */
function problemsWith(change: (files: Record<string, string>) => void) {
  const files = readContentFiles();
  change(files);
  try {
    loadContent(files);
  } catch (error) {
    if (error instanceof ContentError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe("the committed content", () => {
  const content = readContent();

  it("is valid", () => {
    expect(content.pages.length).toBeGreaterThan(0);
  });

  it("has one Spanish page per route, each with an English slug", () => {
    const paths = content.sources.pages.map((page) => page.path).sort();
    expect(paths).toEqual(Object.keys(ENGLISH_PATHS).sort());
    for (const page of content.sources.pages) {
      expect(
        content.pages.some((p) => p.id === page.id && p.locale === "es"),
        page.id
      ).toBe(true);
    }
  });

  it("has a program for every program page, and a page for every program", () => {
    const programPages = content.sources.pages
      .filter((page) => page.path.startsWith("/entrenamiento/"))
      .map((page) => page.id)
      .filter((id) => !["que-programa-elegir", "calendario"].includes(id));
    expect(content.programs.map((program) => program.slug).sort()).toEqual(
      programPages.sort()
    );
  });

  it("keeps the director letter under its anchor on /quienes-somos", () => {
    const about = content.pages.find((page) => page.id === "quienes-somos");
    const ids = about?.blocks.flatMap((block) =>
      block.type === "heading" ? [block.id] : []
    );
    expect(ids).toContain("mensaje-del-director");
  });
});

describe("invalid content fails with the file and field", () => {
  it("names a program's missing hours", () => {
    const problems = problemsWith((files) => {
      const programs: Record<string, unknown>[] = JSON.parse(
        text(files, "content/programs.json")
      );
      files["content/programs.json"] = JSON.stringify(
        programs.map(({ hours, ...program }, index) =>
          index === 2 ? program : { ...program, hours }
        )
      );
    });
    expect(problems).toEqual([expect.stringMatching(PROGRAM_HOURS)]);
  });

  it("names a shortcode left in a page, with its line", () => {
    const problems = problemsWith((files) => {
      files["content/es/contacto.md"] =
        `${text(files, "content/es/contacto.md")}\n[fusion_text]Hola[/fusion_text]\n`;
    });
    expect(problems).toEqual([expect.stringMatching(CONTACTO_SHORTCODE)]);
  });

  it("names a page that lost one of its fixed sections", () => {
    const problems = problemsWith((files) => {
      files["content/es/green-belt.md"] = text(
        files,
        "content/es/green-belt.md"
      ).replace("## Requisitos de certificación", "## Requisitos");
    });
    expect(problems).toEqual([
      'content/es/green-belt.md: missing the section heading "## Requisitos de certificación"',
    ]);
  });

  it("names a home its layout cannot show", () => {
    const problems = problemsWith((files) => {
      files["content/es/inicio.md"] = text(files, "content/es/inicio.md")
        .replace(
          "### Lean Six Sigma",
          "### Lean Six Sigma\n\nOtro.\n\n### Otro"
        )
        .replace("(/consultoria)", "(https://example.com)");
    });
    expect(problems).toEqual([
      'content/es/inicio.md: "## Nuestras metodologías" needs 3 ### methods, each with a paragraph: one per photo tile',
      'content/es/inicio.md: "## Solucionamos contigo" needs a ### with a paragraph and a link to a page of this site (its card and button)',
    ]);
  });

  it("names a page with no docs key and a docs key with no page", () => {
    const problems = problemsWith((files) => {
      const sources = SourcesSchema.parse(
        JSON.parse(text(files, "content/sources.json"))
      );
      // A typo in the key: contacto's entry, under a name no page has.
      const { contacto, ...docs } = sources.docs;
      files["content/sources.json"] = JSON.stringify({
        ...sources,
        docs: { ...docs, contact: contacto ?? null },
      });
    });
    expect(problems).toEqual([
      "content/sources.json docs.contact: not a page in pages",
      "content/sources.json docs.contacto: missing (null until its Doc exists)",
    ]);
  });

  it("names a cohort of an unknown program and a link to no page", () => {
    const problems = problemsWith((files) => {
      files["content/cohorts.json"] = JSON.stringify([
        {
          program: "white-belt",
          start: "2027-01-10",
          end: "2027-02-10",
          city: null,
          modality: "online",
        },
      ]);
      files["content/es/contacto.md"] =
        `${text(files, "content/es/contacto.md")}\n[Precios](/precios)\n`;
    });
    expect(problems).toEqual([
      'content/es/contacto.md: link to "/precios", which is not a page',
      'content/cohorts.json [0].program: "white-belt" is not in content/programs.json',
    ]);
  });
});

describe("contact details stay out of the public repo", () => {
  it("flags an email address or a phone number in the text", () => {
    for (const line of [
      "Escriba a alguien@example.com",
      "Llame al +52 81 0000 0000",
      "Tel: (81) 8000-0000 ext 1",
      "[Correo](mailto:hola@example.com)",
    ]) {
      expect(hasContactData(line), line).toBe(true);
    }
  });

  it("leaves dates, money, hours and figures alone", () => {
    for (const line of [
      "Del 2024-11-03 al 2025-03-02",
      "un beneficio de $20,000 dólares anuales",
      "192 horas, 1,500+ participantes, 80/100",
    ]) {
      expect(hasContactData(line), line).toBe(false);
    }
  });

  it("fails a Sheet row that has one", () => {
    const problems = problemsWith((files) => {
      const programs: Record<string, unknown>[] = JSON.parse(
        text(files, "content/programs.json")
      );
      files["content/programs.json"] = JSON.stringify(
        programs.map((program, index) =>
          index === 0
            ? { ...program, name: "Informes al +52 81 0000 0000" }
            : program
        )
      );
    });
    expect(problems).toEqual([
      "content/programs.json [0]: an email address or phone number: the site shows contact details from PUBLIC_CONTACT, never from the text",
    ]);
  });

  it("fails a page that has one, naming the line", () => {
    const problems = problemsWith((files) => {
      files["content/es/contacto.md"] =
        `${text(files, "content/es/contacto.md")}\nEscríbanos a alguien@example.com\n`;
    });
    expect(problems).toEqual([expect.stringMatching(CONTACTO_PRIVATE)]);
  });
});

describe("content/fixes/hours.json (Q2 to Q4, waiting on the owner)", () => {
  const PAGE = "content/es/que-programa-elegir.md";
  const MX = [
    "- El entrenamiento típico del YB es de una semana (40 horas).",
    "- El entrenamiento del GB es de 2.5 semanas (100 horas).",
    "- Para certificarse deben aprobar 4 exámenes con una calificación mínima de 70/100 y ejecutar un proyecto con beneficios económicos avalados por su organización.",
  ];
  const FIXED = [
    "- El entrenamiento típico del YB es de 48 horas.",
    "- El entrenamiento del GB es de 54 horas en línea.",
    "- Para certificarse deben aprobar 6 exámenes con una calificación mínima de 70/100 y ejecutar un proyecto con beneficios económicos avalados por su organización.",
  ];
  const body = (files: Record<string, string>) =>
    loadContent(files).pages.find(
      (page) => page.id === "que-programa-elegir" && page.locale === "es"
    )?.body ?? "";

  it("off: the page holds the MX text byte for byte", () => {
    const files = readContentFiles();
    const fixes = JSON.parse(text(files, "content/fixes/hours.json"));
    // Whatever is committed: the owner may have turned it on.
    files["content/fixes/hours.json"] = JSON.stringify({
      ...fixes,
      enabled: false,
    });
    const shown = body(files);
    const { "content/fixes/hours.json": _set, ...unfixed } = files;
    expect(shown).toBe(body(unfixed));
    for (const line of MX) {
      expect(shown).toContain(line);
    }
  });

  it("on: the page shows the current facts instead", () => {
    const files = readContentFiles();
    const fixes = JSON.parse(text(files, "content/fixes/hours.json"));
    files["content/fixes/hours.json"] = JSON.stringify({
      ...fixes,
      enabled: true,
    });
    const shown = body(files);
    for (const [index, line] of FIXED.entries()) {
      expect(shown).toContain(line);
      expect(shown).not.toContain(MX[index]);
    }
  });

  it("fails a fix that holds contact details, even off", () => {
    const problems = problemsWith((files) => {
      const fixes = JSON.parse(text(files, "content/fixes/hours.json"));
      files["content/fixes/hours.json"] = JSON.stringify({
        ...fixes,
        enabled: false,
        fixes: [
          ...fixes.fixes,
          {
            id: "Q9",
            mx: "Los YB son normalmente operadores del proceso.",
            fixed: "Informes al +52 81 0000 0000",
          },
        ],
      });
    });
    expect(problems).toEqual([
      "content/fixes/hours.json: an email address or phone number: the site shows contact details from PUBLIC_CONTACT, never from the text",
    ]);
  });

  it("fails when a fix's MX text is no longer on its page, on or off", () => {
    const problems = problemsWith((files) => {
      files[PAGE] = text(files, PAGE).replace("(40 horas)", "(48 horas)");
    });
    expect(problems).toEqual([
      "content/fixes/hours.json Q2: its mx text is on content/es/que-programa-elegir.md 0 times, not once",
    ]);
  });
});

describe("a program's summary", () => {
  it("is the first sentence of its page (brief 09 E5)", () => {
    const { programs } = readContent();
    expect(
      Object.fromEntries(
        programs.map((program) => [program.slug, program.summary])
      )
    ).toEqual({
      champion:
        "Champion es un líder estratégico dentro de la organización, responsable de impulsar y respaldar la implementación de la metodología Lean Six Sigma desde una perspectiva directiva.",
      "yellow-belt":
        "Yellow Belt es un profesional con conocimientos fundamentales en la metodología de mejora continua, capacitado para participar activamente en proyectos de optimización de procesos dentro de su área de trabajo.",
      "green-belt":
        "Green Belt es un profesional altamente capacitado en la mejora de procesos y la optimización operativa.",
      "black-belt":
        "Black Belt es un experto en la metodología de mejora continua Lean Six Sigma, altamente capacitado para liderar proyectos complejos y estratégicos que impacten de manera significativa en la eficiencia y la calidad de los procesos organizacionales.",
      // Its first paragraph links its accreditors: the first plain one.
      "upgrade-black-belt":
        "Se ofrece para aquellos ya certificados como Green Belts y que deseen ascender al nivel de Black Belt.",
      "master-black-belt":
        "Master Black Belt es un líder estratégico y formador experto en la metodología Lean Six Sigma, con un dominio profundo de herramientas estadísticas avanzadas, gestión del cambio y liderazgo organizacional.",
    });
  });

  it("fails a program whose page has no plain paragraph or bullet", () => {
    const problems = problemsWith((files) => {
      files["content/es/champion.md"] =
        "---\ntitle: Champion\ndescription: Champion.\nupdated: 2026-11-30\n---\n## Características de la certificación\n\n[Contacto](/contacto)\n\n## Material de la certificación\n\n## Contenidos del Módulo\n\n## Requisitos de certificación\n";
    });
    expect(problems).toEqual([
      "content/es/champion.md: needs a paragraph or bullet without a link, the program's summary",
    ]);
  });
});

describe("content/stats.json", () => {
  it("holds /entrenamiento's figures as the MX page labels them (E3)", () => {
    expect(readContent().stats).toEqual({
      entrenamiento: [
        { value: "10,521", label: "Ejecutivos & Champions" },
        { value: "1,813", label: "Green Belts & Lean Leaders" },
        { value: "6,458", label: "Black Belts" },
        { value: "353", label: "Master Black Belts" },
      ],
    });
  });

  it("fails figures for a page that does not exist", () => {
    const problems = problemsWith((files) => {
      files["content/stats.json"] = JSON.stringify({
        "no-existe": [{ value: "1", label: "uno" }],
      });
    });
    expect(problems).toEqual([
      "content/stats.json no-existe: not a page in content/sources.json",
    ]);
  });
});
