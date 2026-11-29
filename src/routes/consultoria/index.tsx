import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/content/content-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/consultoria/")({
  loader: () => loadPage("consultoria"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Consultoria,
});

function Consultoria() {
  return <ContentPage data={Route.useLoaderData()} />;
}
