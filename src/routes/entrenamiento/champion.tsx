import { createFileRoute } from "@tanstack/react-router";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/entrenamiento/champion")({
  loader: () => loadPage("champion"),
  head: ({ loaderData }) => pageHead(loaderData, { course: "champion" }),
  component: Champion,
});

function Champion() {
  return <ProgramPage data={Route.useLoaderData()} slug="champion" />;
}
