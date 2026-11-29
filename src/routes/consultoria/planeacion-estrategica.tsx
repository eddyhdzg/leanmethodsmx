import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/content/content-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/consultoria/planeacion-estrategica")({
  loader: () => loadPage("planeacion-estrategica"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: PlaneacionEstrategica,
});

function PlaneacionEstrategica() {
  return <ContentPage data={Route.useLoaderData()} />;
}
