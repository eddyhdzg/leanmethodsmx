import { createFileRoute } from "@tanstack/react-router";
import { ContactPage } from "@/components/content/contact-page";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/contacto")({
  loader: () => loadPage("contacto"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Contacto,
});

/** The hero, the lead form (brief 04) and the PUBLIC_CONTACT block. */
function Contacto() {
  return <ContactPage data={Route.useLoaderData()} />;
}
