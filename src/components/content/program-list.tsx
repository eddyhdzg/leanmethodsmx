import { ProgramCard } from "@/components/layout/program-card";
import { buttonVariants } from "@/components/ui/button-variants";
import type { Program } from "@/content/schema";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";

/** Every program as a card, linking to its page. */
export function ProgramList({ programs }: Readonly<{ programs: Program[] }>) {
  return (
    <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {programs.map((program) => (
        <li key={program.slug}>
          <ProgramCard
            action={
              // It navigates, so it stays an <a>, styled as a button.
              <a
                className={buttonVariants({ variant: "outline" })}
                href={localizeHref(`/entrenamiento/${program.slug}`)}
              >
                {m.program_link({ name: program.name })}
              </a>
            }
            program={program}
          />
        </li>
      ))}
    </ul>
  );
}
