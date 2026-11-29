import { createFileRoute } from "@tanstack/react-router";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/entrenamiento/upgrade-black-belt")({
  loader: () => loadPage("upgrade-black-belt"),
  head: ({ loaderData }) =>
    pageHead(loaderData, { course: "upgrade-black-belt" }),
  component: UpgradeBlackBelt,
});

function UpgradeBlackBelt() {
  return <ProgramPage data={Route.useLoaderData()} slug="upgrade-black-belt" />;
}
