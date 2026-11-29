import { createFileRoute } from "@tanstack/react-router";
import { ContactDetails } from "@/components/content/contact-details";
import { ContentPage } from "@/components/content/content-page";
import { contact } from "@/content/contact";
import { loadPage, pageHead } from "@/content/page-data";

export const Route = createFileRoute("/contacto")({
  loader: () => loadPage("contacto"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Contacto,
});

// The lead form joins this page with brief 04.
function Contacto() {
  return (
    <ContentPage data={Route.useLoaderData()}>
      {contact ? <ContactDetails contact={contact} /> : null}
    </ContentPage>
  );
}
