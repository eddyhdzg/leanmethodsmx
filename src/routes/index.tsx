import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/content/content-page";
import { Testimonials } from "@/components/content/testimonials";
import { Logo } from "@/components/logo";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/")({
  loader: () => loadPage("inicio"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Home,
});

function Home() {
  const data = Route.useLoaderData();
  return (
    <ContentPage data={data} logo={<Logo className="mb-8 h-14 w-auto" />}>
      <Testimonials items={data.testimonials} limit={3} more />
    </ContentPage>
  );
}
