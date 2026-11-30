import { createFileRoute } from "@tanstack/react-router";
import { ConsultoriaPage } from "@/components/content/consultoria-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/consultoria/")({
  loader: () => loadPage("consultoria"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Consultoria,
});

function Consultoria() {
  return <ConsultoriaPage data={Route.useLoaderData()} />;
}
