import { contact } from "@/content/contact";
import type { Cohort, Program } from "@/content/schema";
import { whatsappHref } from "@/lib/contact";
import { dayText, modalityText } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";

/**
 * The upcoming cohorts (already filtered by date and status on the server),
 * or, with none, "Próximas fechas: contáctanos" pointing at /contacto and
 * WhatsApp. `programs` names each cohort's program when it is given.
 */
export function UpcomingCohorts({
  cohorts,
  programs,
}: Readonly<{ cohorts: Cohort[]; programs?: Program[] }>) {
  if (cohorts.length === 0) {
    return <NextDatesContact />;
  }
  return (
    <ul className="mt-4 grid gap-4">
      {cohorts.map((cohort) => {
        const program = programs?.find((p) => p.slug === cohort.program);
        return (
          <li
            className="bg-card text-card-foreground rounded-lg border p-5"
            key={`${cohort.program}-${cohort.start}-${cohort.modality}-${cohort.city}`}
          >
            {program ? (
              <p className="font-ui text-lg font-semibold">
                <a
                  className="text-primary inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                  href={localizeHref(`/entrenamiento/${program.slug}`)}
                >
                  {program.name}
                </a>
              </p>
            ) : null}
            <p className="font-ui font-semibold">
              {m.cohort_dates({
                start: dayText(cohort.start),
                end: dayText(cohort.end),
              })}
            </p>
            <p className="text-muted-foreground">
              {[
                modalityText([cohort.modality]),
                cohort.city,
                cohort.hours ? m.program_hours({ hours: cohort.hours }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              {/* The Sheet's own words ("Abierto al público"), in Spanish
                  on English pages too: marked so. */}
              {cohort.format ? (
                <span lang="es-MX"> · {cohort.format}</span>
              ) : null}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** No date announced yet: the visitor asks instead. */
function NextDatesContact() {
  return (
    <p className="font-ui mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-lg">
      <a
        className="text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        href={localizeHref("/contacto")}
      >
        {m.next_dates_contact()}
      </a>
      {contact ? (
        <a
          className="text-primary inline-flex min-h-11 items-center underline underline-offset-4"
          href={whatsappHref(contact.telephone)}
        >
          {m.next_dates_whatsapp()}
        </a>
      ) : null}
    </p>
  );
}
