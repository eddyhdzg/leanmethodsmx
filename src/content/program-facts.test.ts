import { describe, expect, it } from "vitest";
import { plainText } from "./markdown";
import { readContent } from "./read-content";
import type { Modality } from "./schema";
import { splitSections } from "./sections";

const MODULE = /^Módulo\b/u;

// Brief 09 P3: a program page's facts card (hours, modality, modules, from
// the Sheet) stays, but each fact must be one its own page states. Here,
// per program, the words of its page that state each fact; `null` is a
// fact its page does not state, a question for the owner (PR body), not a
// pass.

interface Stated {
  hours: string;
  modalities: Partial<Record<Modality, string | null>>;
  modules: string;
}

const STATED: Record<string, Stated> = {
  champion: {
    hours: "24 horas de entrenamiento",
    modalities: {
      "in-person": "presencial preferentemente",
      online: "a distancia en línea",
    },
    // Its contents are one module's ("Contenidos del Módulo").
    modules: "Contenidos del Módulo",
  },
  "yellow-belt": {
    hours: "48 horas de entrenamiento",
    modalities: {
      "in-person": "entrenamiento presencial o en línea",
      online: "entrenamiento presencial o en línea",
    },
    modules: "los módulos de Definición y Lean",
  },
  "green-belt": {
    hours: "un total de 54 horas",
    modalities: {
      online: "impartido presencial en sus instalaciones o en línea",
    },
    modules: "Módulo Incremento/Control GB",
  },
  "black-belt": {
    hours: "192 horas de entrenamiento",
    modalities: {
      "in-person": "impartido en sus instalaciones",
      online: "o en línea",
    },
    modules: "El programa se divide en ocho módulos",
  },
  "upgrade-black-belt": {
    hours: "(96 horas)",
    modalities: {
      "in-person": "en forma exclusiva en su empresa (In-Company)",
      // The MX page never says the upgrade is given online.
      online: null,
    },
    modules: "divididas en 4 módulos",
  },
  "master-black-belt": {
    hours: "160 horas de entrenamiento",
    // The MX page names neither modality.
    modalities: { "in-person": null, online: null },
    modules: "4 cursos de una semana",
  },
};

describe("each program page states its facts card", () => {
  const { pages, programs } = readContent();

  it.each(programs.map((program) => [program.slug, program] as const))(
    "%s",
    (slug, program) => {
      const page = pages.find((p) => p.id === slug && p.locale === "es");
      const stated = STATED[slug];
      expect(page, slug).toBeDefined();
      expect(stated, `${slug}: add its facts to STATED`).toBeDefined();
      const body = page?.body ?? "";
      expect(stated?.hours).toContain(`${program.hours} horas`);
      expect(body).toContain(stated?.hours);
      expect(body).toContain(stated?.modules);
      // The card's count is the page's: its contents list one item per
      // "Módulo ...", or, with none, are one module's ("Contenidos del
      // Módulo").
      const contents = splitSections(page?.blocks ?? []).sections.find(
        (section) => section.heading.text.startsWith("Contenidos")
      );
      const listed = (contents?.blocks ?? [])
        .flatMap((block) => (block.type === "list" ? block.items : []))
        .filter((item) => MODULE.test(plainText(item.children))).length;
      expect(Math.max(listed, 1)).toBe(program.modules);
      // Every modality the card shows has its words, or is an open question.
      expect(Object.keys(stated?.modalities ?? {}).sort()).toEqual(
        [...program.modalities].sort()
      );
      const statedWords = Object.values(stated?.modalities ?? {}).filter(
        (words): words is string => typeof words === "string"
      );
      for (const words of statedWords) {
        expect(body).toContain(words);
      }
    }
  );

  it("leaves open only the questions the PR asks the owner", () => {
    const open = Object.entries(STATED).flatMap(([slug, stated]) =>
      Object.entries(stated.modalities)
        .filter(([, words]) => words === null)
        .map(([modality]) => `${slug} ${modality}`)
    );
    expect(open).toEqual([
      "upgrade-black-belt online",
      "master-black-belt in-person",
      "master-black-belt online",
    ]);
  });
});
