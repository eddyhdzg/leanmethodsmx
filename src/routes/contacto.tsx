import { createFileRoute } from "@tanstack/react-router";
import { ContactDetails } from "@/components/content/contact-details";
import { ContentPage } from "@/components/content/content-page";
import { LazyLeadForm } from "@/components/lazy-lead-form";
import { publicContact } from "@/content/contact";
import { loadPage, pageHead } from "@/content/page-data";
import { HTML_LANG } from "@/lib/i18n";
import { getLocale } from "@/paraglide/runtime.js";

export const Route = createFileRoute("/contacto")({
  loader: () => loadPage("contacto"),
  head: ({ loaderData }) => pageHead(loaderData),
  component: Contacto,
});

/** The page's text, the lead form (brief 04) and the PUBLIC_CONTACT block. */
function Contacto() {
  const details = publicContact(HTML_LANG[getLocale()]);
  return (
    <ContentPage data={Route.useLoaderData()}>
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="max-w-2xl">
          <LazyLeadForm />
        </div>
        {details ? <ContactDetails contact={details} /> : null}
      </div>
    </ContentPage>
  );
}
