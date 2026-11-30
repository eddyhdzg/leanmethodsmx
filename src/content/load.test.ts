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
            ? { ...program, summary: "Informes al +52 81 0000 0000" }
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
