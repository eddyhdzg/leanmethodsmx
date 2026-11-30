import { createIsomorphicFn } from "@tanstack/react-start";
import { lazy, Suspense } from "react";
import { keepPrerendered } from "@/lib/chunk-reload";
// The props by `import type` (AGENTS.md, lazy blocks): a `typeof` the
// static imports below would keep them in the browser build.
import type {
  ProgramSectionsProps,
  ProgramsTailProps,
} from "./choose-program-below";
import {
  ProgramSections as ProgramSectionsNow,
  ProgramsTail as ProgramsTailNow,
} from "./choose-program-below";
import type { TrainingEndProps, TrainingMiddleProps } from "./training-below";
import {
  TrainingEnd as TrainingEndNow,
  TrainingMiddle as TrainingMiddleNow,
} from "./training-below";

// What /entrenamiento and ¿Qué programa elegir? show below their first
// screen (the program table, the diagram, the sections, the cards, the
// dates), its code loaded after the page's own. In Lighthouse's simulation
// every script a page loads at once delays its hero photo: with this code
// on the first load (146 KiB), main's CI scored ¿Qué programa elegir?
// 0.94. The server renders it all in place; the browser keeps the
// prerendered markup until each chunk arrives (keepPrerendered). A tap on
// the table's or the diagram's button before then does nothing. Nothing
// re-renders these pages after hydration; a prop change before a chunk
// lands would make React drop that markup until the chunk arrives.
const blocks = createIsomorphicFn()
  .server(() => ({
    ProgramSections: ProgramSectionsNow,
    ProgramsTail: ProgramsTailNow,
    TrainingEnd: TrainingEndNow,
    TrainingMiddle: TrainingMiddleNow,
  }))
  .client(() => ({
    ProgramSections: lazy(() =>
      import("./choose-program-below").then(
        (module) => ({ default: module.ProgramSections }),
        keepPrerendered
      )
    ),
    ProgramsTail: lazy(() =>
      import("./choose-program-below").then(
        (module) => ({ default: module.ProgramsTail }),
        keepPrerendered
      )
    ),
    TrainingEnd: lazy(() =>
      import("./training-below").then(
        (module) => ({ default: module.TrainingEnd }),
        keepPrerendered
      )
    ),
    TrainingMiddle: lazy(() =>
      import("./training-below").then(
        (module) => ({ default: module.TrainingMiddle }),
        keepPrerendered
      )
    ),
  }));
const { ProgramSections, ProgramsTail, TrainingEnd, TrainingMiddle } = blocks();

/** ¿Qué programa elegir?'s program sections and cards, loaded later. */
export function LazyProgramSections(props: ProgramSectionsProps) {
  return (
    <Suspense fallback={null}>
      <ProgramSections {...props} />
    </Suspense>
  );
}

/** The program table and the levels diagram, loaded later. */
export function LazyProgramsTail(props: ProgramsTailProps) {
  return (
    <Suspense fallback={null}>
      <ProgramsTail {...props} />
    </Suspense>
  );
}

/** /entrenamiento's cards and dates, loaded later. */
export function LazyTrainingEnd(props: TrainingEndProps) {
  return (
    <Suspense fallback={null}>
      <TrainingEnd {...props} />
    </Suspense>
  );
}

/** /entrenamiento's modalities, figures and table, loaded later. */
export function LazyTrainingMiddle(props: TrainingMiddleProps) {
  return (
    <Suspense fallback={null}>
      <TrainingMiddle {...props} />
    </Suspense>
  );
}
