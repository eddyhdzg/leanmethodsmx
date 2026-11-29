import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/content/content-page";
import { Testimonials } from "@/components/content/testimonials";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/")({
  loader: () => loadPage("inicio"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Home,
});

function Home() {
  const data = Route.useLoaderData();
  return (
    <ContentPage data={data}>
      <Testimonials items={data.testimonials} limit={3} more />
    </ContentPage>
  );
}
