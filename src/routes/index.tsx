import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/content/home-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/")({
  loader: () => loadPage("inicio"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Home,
});

function Home() {
  return <HomePage data={Route.useLoaderData()} />;
}
