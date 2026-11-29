import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/content/content-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/aviso-de-privacidad")({
  loader: () => loadPage("aviso-de-privacidad"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: AvisoDePrivacidad,
});

function AvisoDePrivacidad() {
  return <ContentPage data={Route.useLoaderData()} />;
}
