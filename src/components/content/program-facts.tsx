import type { Program } from "@/content/schema";
import { modalityText } from "@/lib/format";
import { m } from "@/paraglide/messages.js";

/** Hours, modality and modules, from the Sheet's Programas tab. */
export function ProgramFacts({ program }: Readonly<{ program: Program }>) {
  return (
    <dl className="font-ui mt-6 flex flex-wrap gap-x-10 gap-y-3">
      <div>
        <dt className="text-muted-foreground text-sm">
          {m.program_duration()}
        </dt>
        <dd className="text-lg font-semibold">
          {m.program_hours({ hours: program.hours })}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-sm">
          {m.program_modality()}
        </dt>
        <dd className="text-lg font-semibold">
          {modalityText(program.modalities)}
        </dd>
      </div>
      {program.modules ? (
        <div>
          <dt className="text-muted-foreground text-sm">
            {m.program_modules()}
          </dt>
          <dd className="text-lg font-semibold">{program.modules}</dd>
        </div>
      ) : null}
    </dl>
  );
}
