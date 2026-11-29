import { createFileRoute } from "@tanstack/react-router";
import { UpcomingCohorts } from "@/components/content/cohorts";
import { ContentPage } from "@/components/content/content-page";
import { loadPage, pageHead } from "@/content/page-data";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/entrenamiento/calendario")({
  loader: () => loadPage("calendario"),
  head: ({ loaderData }) => pageHead(loaderData, { events: true }),
  component: Calendario,
});

function Calendario() {
  const data = Route.useLoaderData();
  return (
    <ContentPage data={data}>
      <section aria-labelledby="proximas-fechas" className="mt-16">
        <h2
          className="font-ui scroll-mt-24 text-2xl font-semibold"
          id="proximas-fechas"
        >
          {m.cohorts_title()}
        </h2>
        <UpcomingCohorts cohorts={data.cohorts} programs={data.programs} />
      </section>
    </ContentPage>
  );
}
