import { createFileRoute } from "@tanstack/react-router";
import { ClientLogos } from "@/components/content/client-logos";
import { ContentPage } from "@/components/content/content-page";
import { Testimonials } from "@/components/content/testimonials";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/quienes-somos")({
  loader: () => loadPage("quienes-somos"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: QuienesSomos,
});

function QuienesSomos() {
  const data = Route.useLoaderData();
  return (
    <ContentPage data={data}>
      <Testimonials items={data.testimonials} />
      <ClientLogos />
    </ContentPage>
  );
}
