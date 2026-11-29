import { createFileRoute } from "@tanstack/react-router";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/entrenamiento/green-belt")({
  loader: () => loadPage("green-belt"),
  head: ({ loaderData }) => pageHead(loaderData, { course: "green-belt" }),
  component: GreenBelt,
});

function GreenBelt() {
  return <ProgramPage data={Route.useLoaderData()} slug="green-belt" />;
}
