import { ChevronRightIcon } from "lucide-react";

/**
 * Three cards in order, joined by steel chevrons (Tu gente › Nuestro equipo
 * › Reto resuelto): a row on wide screens, a column on a phone, where the
 * chevrons point down.
 */
export function FlowSteps({
  steps,
}: Readonly<{ steps: readonly { body: string; title: string }[] }>) {
  return (
    <ol className="flex flex-col items-center gap-4 md:flex-row md:items-stretch md:justify-center">
      {steps.map((step, index) => (
        <li
          className="flex w-full flex-col items-center gap-4 md:w-auto md:flex-row"
          key={step.title}
        >
          {index > 0 ? (
            <ChevronRightIcon
              aria-hidden
              className="text-brand-steel size-10 shrink-0 rotate-90 md:rotate-0"
            />
          ) : null}
          <div className="bg-card text-card-foreground flex h-full w-full max-w-xs flex-col items-center gap-4 rounded-md px-5 py-10 text-center shadow-xl md:w-64">
            {/* font-title-caps' look at 28 px: "RESUELTO" fits a card. */}
            <h3 className="font-ui text-primary text-[1.75rem] leading-tight font-light tracking-[0.17em] text-balance uppercase">
              {step.title}
            </h3>
            <p className="text-ink">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
