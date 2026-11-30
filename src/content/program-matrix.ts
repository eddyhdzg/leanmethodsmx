import type { ProgramMatrix } from "./schema.ts";

/**
 * content/program-matrix.json read as a table: the program table on
 * /entrenamiento and ¿Qué programa elegir?, the text agents read in its
 * place (a GFM table in the pages' .md twins and llms-full.txt) and its
 * search entry. Pure data, so the page and the build share it.
 */

/** The pages that show the table, by page id. */
export const MATRIX_PAGES: ReadonlySet<string> = new Set([
  "entrenamiento",
  "que-programa-elegir",
]);

/** Whether `program` covers `phase` of `level`. */
export function covers(
  matrix: ProgramMatrix,
  program: string,
  level: string,
  phase: string
): boolean {
  const covered = matrix.covers[program]?.[level];
  return covered === "all" || (covered?.includes(phase) ?? false);
}

/** A program's covered phases, level by level, in the table's order. */
export function coverage(
  matrix: ProgramMatrix,
  program: string
): { level: string; phases: string[] }[] {
  return matrix.levels.flatMap((level) => {
    const phases = matrix.phases.filter((phase) =>
      covers(matrix, program, level.id, phase)
    );
    return phases.length > 0 ? [{ level: level.label, phases }] : [];
  });
}

/** One line per program: "Black Belt: Básico: Definición, Lean... Avanzado: ...". */
export function coverageText(matrix: ProgramMatrix): string[] {
  return matrix.programs.map((program) => {
    const levels = coverage(matrix, program).map(
      ({ level, phases }) => `${level}: ${phases.join(", ")}`
    );
    return `${matrix.labels[program] ?? program}: ${levels.join(". ")}.`;
  });
}

/** What a cell says to a screen reader, and in the GFM table. */
export interface CellWords {
  covered: string;
  missing: string;
}

const cell = (text: string) => text.replaceAll("|", "\\|");

/**
 * The table as GFM: a column for the level, one for the phase, one per
 * program; each cell says whether the program covers that phase.
 */
export function matrixMarkdown(
  matrix: ProgramMatrix,
  caption: string,
  words: CellWords,
  headings: { level: string; phase: string }
): string {
  const head = [
    headings.level,
    headings.phase,
    ...matrix.programs.map((program) => matrix.labels[program] ?? program),
  ];
  const rows = matrix.levels.flatMap((level) =>
    matrix.phases.map((phase) => [
      level.label,
      phase,
      ...matrix.programs.map((program) =>
        covers(matrix, program, level.id, phase) ? words.covered : words.missing
      ),
    ])
  );
  const line = (cells: string[]) => `| ${cells.map(cell).join(" | ")} |`;
  return [
    `## ${caption}`,
    "",
    line(head),
    line(head.map(() => "---")),
    ...rows.map(line),
  ].join("\n");
}
