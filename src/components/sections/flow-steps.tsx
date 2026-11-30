import { ChevronRightIcon } from "lucide-react";

/**
 * Three cards in order, joined by steel chevrons (Tu gente › Nuestro equipo
 * › Reto resuelto): a row from 1024 px, where three 256 px cards fit; below
 * that a column, the chevrons pointing down and the cards full width on a
 * phone.
 */
export function FlowSteps({
  steps,
}: Readonly<{ steps: readonly { body: string; title: string }[] }>) {
  return (
    <ol className="flex flex-col items-center gap-4 lg:flex-row lg:items-stretch lg:justify-center">
      {steps.map((step, index) => (
        <li
          className="flex w-full flex-col items-center gap-4 lg:w-auto lg:flex-row"
          key={step.title}
        >
          {index > 0 ? (
            <ChevronRightIcon
              aria-hidden
              className="text-brand-steel size-10 shrink-0 rotate-90 lg:rotate-0"
            />
          ) : null}
          <div className="bg-card text-card-foreground flex h-full w-full max-w-sm flex-col items-center gap-4 rounded-md px-5 py-10 text-center shadow-xl lg:w-64">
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
