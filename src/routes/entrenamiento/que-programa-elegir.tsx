import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/content/content-page";
import { ProgramList } from "@/components/content/program-list";
import { loadPage, pageHead } from "@/content/page-data";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/entrenamiento/que-programa-elegir")({
  loader: () => loadPage("que-programa-elegir"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: QueProgramaElegir,
});

function QueProgramaElegir() {
  const data = Route.useLoaderData();
  return (
    <ContentPage data={data}>
      <section aria-labelledby="certificaciones" className="mt-16">
        <h2
          className="font-ui scroll-mt-24 text-2xl font-semibold"
          id="certificaciones"
        >
          {m.programs_title()}
        </h2>
        <ProgramList programs={data.programs} />
      </section>
    </ContentPage>
  );
}
