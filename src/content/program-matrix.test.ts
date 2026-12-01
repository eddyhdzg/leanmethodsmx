import { describe, expect, it } from "vitest";
import { localized } from "./load";
import {
  coverage,
  coverageText,
  covers,
  MATRIX_PAGES,
  matrixMarkdown,
} from "./program-matrix";
import { readContent } from "./read-content";
import { ProgramMatrixSchema } from "./schema";

const content = readContent();
const { matrix, sources } = content;

const PHASES = [
  "Definición",
  "Lean",
  "Medición",
  "Análisis",
  "Incremento",
  "Control",
];

/** Every covered cell, as "program: level phase", in the table's order. */
function coveredCells(): string[] {
  return matrix.programs.flatMap((program) =>
    matrix.levels.flatMap((level) =>
      matrix.phases
        .filter((phase) => covers(matrix, program, level.id, phase))
        .map((phase) => `${program}: ${level.id} ${phase}`)
    )
  );
}

describe("content/program-matrix.json (the MX programas.jpg, 2025)", () => {
  it("covers 1 + 2 + 6 + 6 + 12 = 27 cells, program by program", () => {
    const counts = matrix.programs.map(
      (program) =>
        coveredCells().filter((cell) => cell.startsWith(`${program}:`)).length
    );
    expect(matrix.programs).toEqual([
      "champion",
      "yellow-belt",
      "green-belt",
      "upgrade-black-belt",
      "black-belt",
    ]);
    expect(counts).toEqual([1, 2, 6, 6, 12]);
    expect(coveredCells()).toHaveLength(27);
  });

  it("covers exactly the phases the MX table marks", () => {
    expect(matrix.phases).toEqual(PHASES);
    expect(
      Object.fromEntries(
        matrix.programs.map((program) => [program, coverage(matrix, program)])
      )
    ).toEqual({
      champion: [{ level: "Básico", phases: ["Definición"] }],
      "yellow-belt": [{ level: "Básico", phases: ["Definición", "Lean"] }],
      "green-belt": [{ level: "Básico", phases: PHASES }],
      "upgrade-black-belt": [{ level: "Avanzado", phases: PHASES }],
      "black-belt": [
        { level: "Básico", phases: PHASES },
        { level: "Avanzado", phases: PHASES },
      ],
    });
  });

  it("heads its columns with the MX table's labels", () => {
    expect(matrix.programs.map((program) => matrix.labels[program])).toEqual([
      "Champion",
      "Yellow Belt",
      "Green Belt",
      "Upgrade GB to BB",
      "Black Belt",
    ]);
  });

  it("is shown on pages that exist", () => {
    const ids = sources.pages.map((page) => page.id);
    for (const id of MATRIX_PAGES) {
      expect(ids).toContain(id);
    }
  });

  it("reads as one line per program for search", () => {
    expect(coverageText(matrix)).toContain(
      "Yellow Belt: Básico: Definición, Lean."
    );
  });

  it("writes a GFM table: a row per level and phase, a column per program", () => {
    const table = matrixMarkdown(
      matrix,
      "Programas: fases que cubre cada certificación",
      { covered: "Incluido", missing: "No incluido" },
      { level: "Nivel", phase: "Fase" }
    ).split("\n");
    expect(table.slice(0, 4)).toEqual([
      "## Programas: fases que cubre cada certificación",
      "",
      "| Nivel | Fase | Champion | Yellow Belt | Green Belt | Upgrade GB to BB | Black Belt |",
      "| --- | --- | --- | --- | --- | --- | --- |",
    ]);
    expect(table).toHaveLength(4 + 12);
    expect(table).toContain(
      "| Básico | Lean | No incluido | Incluido | Incluido | No incluido | Incluido |"
    );
    expect(table.at(-1)).toBe(
      "| Avanzado | Control | No incluido | No incluido | No incluido | Incluido | Incluido |"
    );
  });
});

describe("the table on English pages", () => {
  const english = localized(content, "en").matrix;

  it("names its levels and phases in English, and covers the same cells", () => {
    expect(english.levels.map((level) => level.label)).toEqual([
      "Basic",
      "Advanced",
    ]);
    expect(english.phases).toEqual([
      "Definition",
      "Lean",
      "Measure",
      "Analyze",
      "Improve",
      "Control",
    ]);
    expect(coverage(english, "yellow-belt")).toEqual([
      { level: "Basic", phases: ["Definition", "Lean"] },
    ]);
    expect(coverageText(english)).toContain(
      "Black Belt: Basic: Definition, Lean, Measure, Analyze, Improve, Control. Advanced: Definition, Lean, Measure, Analyze, Improve, Control."
    );
    expect(english.labels).toEqual(matrix.labels);
    expect("en" in english).toBe(false);
  });
});

describe("ProgramMatrixSchema", () => {
  const valid = {
    programs: ["champion"],
    labels: { champion: "Champion" },
    levels: [{ id: "basico", label: "Básico" }],
    phases: ["Definición"],
    covers: { champion: { basico: ["Definición"] } },
    en: { levels: { basico: "Basic" }, phases: ["Definition"] },
  };

  it("takes a valid matrix", () => {
    expect(ProgramMatrixSchema.safeParse(valid).success).toBe(true);
  });

  it("names a level, phase, program or label it does not know", () => {
    const result = ProgramMatrixSchema.safeParse({
      ...valid,
      labels: {},
      covers: {
        champion: { avanzado: ["Lean"] },
        "black-belt": { basico: "all" },
      },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'no column label for "champion"',
      'unknown level "avanzado", phase "Lean"',
      '"black-belt" is not in programs',
    ]);
  });

  it("names a level or a phase with no English name", () => {
    const result = ProgramMatrixSchema.safeParse({
      ...valid,
      en: { levels: { avanzado: "Advanced" }, phases: [] },
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "name each level once in English: basico",
      "name the 1 phases in English, in their order",
    ]);
  });
});
