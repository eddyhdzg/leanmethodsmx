import { createFileRoute } from "@tanstack/react-router";
import { QuienesSomosPage } from "@/components/content/quienes-somos-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/quienes-somos")({
  loader: () => loadPage("quienes-somos"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: QuienesSomos,
});

function QuienesSomos() {
  return <QuienesSomosPage data={Route.useLoaderData()} />;
}
