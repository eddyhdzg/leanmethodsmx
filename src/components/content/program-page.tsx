import type { LoadedPage } from "@/content/page-data";
import { m } from "@/paraglide/messages.js";
import { UpcomingCohorts } from "./cohorts";
import { ContentPage } from "./content-page";
import { ProgramFacts } from "./program-facts";

/** A program: its facts, its page text, then its next dates. */
export function ProgramPage({
  data,
  slug,
}: Readonly<{ data: LoadedPage; slug: string }>) {
  const program = data.programs.find((p) => p.slug === slug);
  const cohorts = data.cohorts.filter((cohort) => cohort.program === slug);
  return (
    <ContentPage
      data={data}
      lead={program ? <ProgramFacts program={program} /> : null}
    >
      <section aria-labelledby="proximas-fechas" className="mt-16">
        <h2
          className="font-ui scroll-mt-24 text-2xl font-semibold"
          id="proximas-fechas"
        >
          {m.cohorts_title()}
        </h2>
        <UpcomingCohorts cohorts={cohorts} />
      </section>
    </ContentPage>
  );
}
