import { createIsomorphicFn } from "@tanstack/react-start";
import type { ComponentType } from "react";
import { lazy, Suspense } from "react";
import { keepPrerendered } from "@/lib/chunk-reload";
// The props by `import type`: a `typeof ProgramMatrixBlockNow` would keep
// the import below in the browser build (verbatimModuleSyntax), and with it
// the table's whole chunk on the page's first load.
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

/** ProgramMatrixBlock, its code loaded after the page's own. */
export function LazyProgramMatrixBlock(props: Props) {
  return (
    <Suspense fallback={null}>
      <Block {...props} />
    </Suspense>
  );
}
