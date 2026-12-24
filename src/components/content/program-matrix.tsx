import type { ReactNode } from "react";
import programas from "@/assets/fotos/entrenamiento/programas.jpg?w=796&lightbox";
import { covers } from "@/content/program-matrix";
import type { Locale, ProgramMatrix } from "@/content/schema";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { ViewImageButton } from "./zoomable-image";

/**
 * Each belt's colors, as the MX table draws them: the header filled, a
 * covered cell tinted (25% of the fill on dark, with the page's text).
 * Black stays black, outlined on dark so it does not melt into the page.
 */
const BELTS: Readonly<Record<string, { head: string; cell: string }>> = {
  champion: {
    head: "bg-belt-champion text-belt-champion-foreground",
    cell: "bg-belt-champion/15 dark:bg-belt-champion/25",
  },
  "yellow-belt": {
    head: "bg-belt-yellow text-belt-yellow-foreground",
    cell: "bg-belt-yellow text-belt-yellow-foreground dark:bg-belt-yellow/25 dark:text-foreground",
  },
  "green-belt": {
    head: "bg-belt-green text-belt-green-foreground",
    cell: "bg-belt-green-tint text-belt-green-foreground dark:bg-belt-green/25 dark:text-foreground",
  },
  "upgrade-black-belt": {
    head: "bg-belt-upgrade text-belt-upgrade-foreground",
    cell: "bg-belt-upgrade/15 dark:bg-belt-upgrade/25",
  },
  "black-belt": {
    head: "bg-belt-black text-belt-black-foreground dark:border dark:border-muted-foreground",
    cell: "bg-belt-black text-belt-black-foreground dark:border dark:border-muted-foreground",
  },
};

/** A program the table's colors do not know yet: the muted tint. */
const PLAIN = { head: "bg-muted", cell: "bg-muted" };

/** Read top to bottom below 640 px, so five columns fit a 360 px phone. */
const UPRIGHT_ON_PHONE =
  "[writing-mode:vertical-rl] rotate-180 sm:[writing-mode:horizontal-tb] sm:rotate-0";

/**
 * Which phases of each level every program covers
 * (content/program-matrix.json), as a table: a column per program in its
 * belt's color, a row per phase, grouped by level. A covered cell shows a
 * dot and says "Incluido" to a screen reader; the others say "No incluido",
 * so no cell speaks through its color alone. Its first two columns are
 * fixed and the five belts share the rest, so it fits a 320 px screen
 * (upright headers below 640 px) and never scrolls.
 */
function ProgramMatrixTable({
  caption,
  className,
  matrix,
}: Readonly<{ caption: string; className?: string; matrix: ProgramMatrix }>) {
  return (
    <table
      className={cn(
        "font-ui w-full table-fixed border-separate border-spacing-0 text-sm",
        className
      )}
    >
      <caption className="text-primary pb-4 text-base font-semibold text-balance">
        {caption}
      </caption>
      <colgroup>
        <col className="w-8" />
        <col className="w-24 sm:w-36" />
      </colgroup>
      <thead>
        <tr>
          <td colSpan={2} />
          {matrix.programs.map((program) => (
            <th
              className={cn(
                "h-32 border-b p-2 text-xs font-semibold tracking-wide uppercase sm:h-auto sm:text-sm",
                (BELTS[program] ?? PLAIN).head
              )}
              key={program}
              scope="col"
            >
              <span className={cn("inline-block", UPRIGHT_ON_PHONE)}>
                {matrix.labels[program] ?? program}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      {matrix.levels.map((level) => (
        <tbody key={level.id}>
          {matrix.phases.map((phase, index) => (
            <tr key={phase}>
              {index === 0 ? (
                <th
                  className="border-border border-y border-l text-xs font-bold tracking-widest uppercase [text-orientation:upright] [writing-mode:vertical-rl]"
                  rowSpan={matrix.phases.length}
                  scope="rowgroup"
                >
                  {level.label}
                </th>
              ) : null}
              <th
                className="border-border h-10 border-x border-b px-2 text-left font-semibold"
                scope="row"
              >
                {phase}
              </th>
              {matrix.programs.map((program) =>
                covers(matrix, program, level.id, phase) ? (
                  <td
                    className={cn(
                      "text-center",
                      (BELTS[program] ?? PLAIN).cell
                    )}
                    key={program}
                  >
                    <span aria-hidden="true">●</span>
                    <span className="sr-only">{m.matrix_included()}</span>
                  </td>
                ) : (
                  <td key={program}>
                    <span className="sr-only">{m.matrix_not_included()}</span>
                  </td>
                )
              )}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

export type ProgramMatrixBlockProps = Readonly<{
  caption: string;
  children?: ReactNode;
  locale: Locale;
  matrix: ProgramMatrix;
  /** The words of the button that opens the original drawing. */
  original: string;
}>;

/**
 * The table, then a button that opens the MX drawing it was read from
 * (`programas.jpg`, 2025) in the lightbox, and what the page adds beside
 * it. The drawing's alt text reads the table out, in the text's language.
 */
export function ProgramMatrixBlock({
  caption,
  children,
  locale,
  matrix,
  original,
}: ProgramMatrixBlockProps) {
  return (
    <div className="flex flex-col items-center gap-8">
      <ProgramMatrixTable
        caption={caption}
        className="max-w-3xl"
        matrix={matrix}
      />
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        <ViewImageButton
          alt={m.training_programs_alt({}, { locale })}
          full={programas}
        >
          {original}
        </ViewImageButton>
        {children}
      </div>
    </div>
  );
}
