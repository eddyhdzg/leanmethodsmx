import { LazyLeadForm } from "@/components/lazy-lead-form";
import type { LoadedPage } from "@/content/page-data";
import type { LeadProgram } from "@/lib/lead-schema";
import { m } from "@/paraglide/messages.js";
import { UpcomingCohorts } from "./cohorts";
import { ContentPage } from "./content-page";
import { ProgramFacts } from "./program-facts";

const SECTION_TITLE = "font-ui scroll-mt-24 text-2xl font-semibold";

/**
 * A program: its facts, its page text, its next dates, and the lead form
 * with the program already chosen (brief 04).
 */
export function ProgramPage({
  data,
  slug,
}: Readonly<{ data: LoadedPage; slug: LeadProgram }>) {
  const program = data.programs.find((p) => p.slug === slug);
  const cohorts = data.cohorts.filter((cohort) => cohort.program === slug);
  return (
    <ContentPage
      data={data}
      lead={program ? <ProgramFacts program={program} /> : null}
    >
      <section aria-labelledby="proximas-fechas" className="mt-16 max-w-3xl">
        <h2 className={SECTION_TITLE} id="proximas-fechas">
          {m.cohorts_title()}
        </h2>
        <UpcomingCohorts cohorts={cohorts} />
      </section>
      <section aria-labelledby="solicita-informacion" className="mt-16">
        <h2 className={SECTION_TITLE} id="solicita-informacion">
          {m.program_form_title()}
        </h2>
        <div className="mt-6 max-w-2xl">
          <LazyLeadForm program={slug} />
        </div>
      </section>
    </ContentPage>
  );
}
