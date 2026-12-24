import { createIsomorphicFn } from "@tanstack/react-start";
import type { ComponentType } from "react";
import { lazy, Suspense } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { keepPrerendered } from "@/lib/chunk-reload";
import { m } from "@/paraglide/messages.js";
// The props by `import type`: Start's compiler would count a
// `typeof ProgramMatrixBlockNow` as a use of the import below, and
// verbatimModuleSyntax would then keep that import in the browser build,
// with the table's whole chunk on the page's first load.
import type { ProgramMatrixBlockProps as Props } from "./program-matrix";
import { ProgramMatrixBlock as ProgramMatrixBlockNow } from "./program-matrix";

// The program table and its lightbox button sit below the fold, so their
// code (the table, the zoom triggers, the icon) stays off the page's first
// load: the server renders them in place, and the browser fetches their
// chunk once React hydrates, keeping the prerendered table until then
// (AGENTS.md on lazy blocks; a stale chunk reloads, keepPrerendered).
// Start's compiler keeps one branch per build and drops the other's imports.
const matrixBlock = createIsomorphicFn()
  .server((): ComponentType<Props> => ProgramMatrixBlockNow)
  .client(() =>
    lazy(
      (): Promise<{ default: ComponentType<Props> }> =>
        import("./program-matrix").then(
          (module) => ({ default: module.ProgramMatrixBlock }),
          keepPrerendered
        )
    )
  );
const Block = matrixBlock();

/**
 * The table's columns and rows and the button under it (program-matrix.tsx)
 * while their code loads, so what follows them stays put. Its caption and
 * phases are the page's own text, so they show at once. Only a visit from
 * another page of the site sees it: on a full load the prerendered table is
 * already there.
 */
function ProgramMatrixSkeleton({ caption, children, matrix, original }: Props) {
  return (
    <div className="flex flex-col items-center gap-8">
      <table
        aria-hidden="true"
        className="font-ui w-full max-w-3xl table-fixed border-separate border-spacing-0 text-sm"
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
              <td
                className="h-32 border-b p-2 text-center text-xs font-semibold tracking-wide uppercase sm:h-auto sm:text-sm"
                key={program}
              >
                {/* The program's name, unseen: upright on a phone and in as
                    many lines as the table's, which set the row's height. */}
                <Skeleton className="inline-block [writing-mode:vertical-rl] sm:[writing-mode:horizontal-tb]">
                  <span className="invisible">
                    {matrix.labels[program] ?? program}
                  </span>
                </Skeleton>
              </td>
            ))}
          </tr>
        </thead>
        {matrix.levels.map((level) => (
          <tbody key={level.id}>
            {matrix.phases.map((phase) => (
              <tr key={phase}>
                <td />
                <td className="border-border h-10 border-x border-b px-2 text-left font-semibold">
                  {phase}
                </td>
                {matrix.programs.map((program) => (
                  <td className="text-center" key={program}>
                    <SkeletonText className="size-4 rounded-full" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        {/* As wide as the button, so a link beside it stays put too. */}
        <Skeleton className="flex rounded-full">
          <span
            className={buttonVariants({
              variant: "outline-brand",
              className: "invisible",
            })}
          >
            <span className="size-5" />
            {original}
          </span>
        </Skeleton>
        {children}
      </div>
    </div>
  );
}

/** ProgramMatrixBlock, its code loaded after the page's own. */
export function LazyProgramMatrixBlock(
  props: Omit<Props, "caption" | "original">
) {
  // Read here for both: a message that two chunks import gets a chunk of
  // its own, one more request on the page's first load.
  const words = { caption: m.matrix_caption(), original: m.matrix_original() };
  return (
    <Suspense fallback={<ProgramMatrixSkeleton {...props} {...words} />}>
      <Block {...props} {...words} />
    </Suspense>
  );
}
