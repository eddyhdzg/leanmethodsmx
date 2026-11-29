import { createFileRoute } from "@tanstack/react-router";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/entrenamiento/black-belt")({
  loader: () => loadPage("black-belt"),
  head: ({ loaderData }) => pageHead(loaderData, { course: "black-belt" }),
  component: BlackBelt,
});

function BlackBelt() {
  return <ProgramPage data={Route.useLoaderData()} slug="black-belt" />;
}
