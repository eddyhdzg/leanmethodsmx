import { createFileRoute } from "@tanstack/react-router";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/entrenamiento/master-black-belt")({
  loader: () => loadPage("master-black-belt"),
  head: ({ loaderData }) =>
    pageHead(loaderData, { course: "master-black-belt" }),
  component: MasterBlackBelt,
});

function MasterBlackBelt() {
  return <ProgramPage data={Route.useLoaderData()} slug="master-black-belt" />;
}
