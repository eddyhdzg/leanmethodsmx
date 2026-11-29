import type { Program } from "@/content/schema";
import { modalityText } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";

/** Every program with its hours and modality, linking to its page. */
export function ProgramList({ programs }: Readonly<{ programs: Program[] }>) {
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {programs.map((program) => (
        <li
          className="bg-card text-card-foreground flex flex-col gap-2 rounded-lg border p-5"
          key={program.slug}
        >
          <h3 className="font-ui text-lg font-semibold">
            <a
              className="text-primary underline-offset-4 hover:underline"
              href={localizeHref(`/entrenamiento/${program.slug}`)}
            >
              {m.program_link({ name: program.name })}
            </a>
          </h3>
          <p className="font-ui text-muted-foreground text-sm">
            {m.program_hours({ hours: program.hours })} ·{" "}
            {modalityText(program.modalities)}
          </p>
          <p>{program.summary}</p>
        </li>
      ))}
    </ul>
  );
}
