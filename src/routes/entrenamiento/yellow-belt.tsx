import { createFileRoute } from "@tanstack/react-router";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/entrenamiento/yellow-belt")({
  loader: () => loadPage("yellow-belt"),
  head: ({ loaderData }) => pageHead(loaderData, { course: "yellow-belt" }),
  component: YellowBelt,
});

function YellowBelt() {
  return <ProgramPage data={Route.useLoaderData()} slug="yellow-belt" />;
}
