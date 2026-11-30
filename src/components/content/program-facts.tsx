import type { ReactNode } from "react";
import type { Program } from "@/content/schema";
import { modalityText } from "@/lib/format";
import { m } from "@/paraglide/messages.js";

/** A row of the card: the fact's name, then its value, hairlines between. */
function Fact({ label, value }: Readonly<{ label: string; value: ReactNode }>) {
  return (
    <div className="col-span-2 grid grid-cols-subgrid items-baseline border-b py-4 first:pt-0 last:border-b-0 last:pb-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  );
}

/**
 * Hours, modality and modules, from the Sheet's Programas tab, as a card in
 * two columns: each fact's name, then its value.
 */
export function ProgramFacts({ program }: Readonly<{ program: Program }>) {
  return (
    <dl className="bg-card text-card-foreground font-ui grid grid-cols-[auto_1fr] gap-x-8 rounded-md p-6 shadow-xl md:p-8">
      <Fact
        label={m.program_duration()}
        value={m.program_hours({ hours: program.hours })}
      />
      <Fact
        label={m.program_modality()}
        value={modalityText(program.modalities)}
      />
      {program.modules ? (
        <Fact label={m.program_modules()} value={program.modules} />
      ) : null}
    </dl>
  );
}
