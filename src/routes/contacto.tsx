import { createFileRoute } from "@tanstack/react-router";
import { Container, Section } from "@/components/layout/container";
import { Hero } from "@/components/layout/hero";
import { LeadForm } from "@/components/lead-form";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

// ponytail: the form alone until brief 02 brings the page's copy and the
// contact details; it keeps the form.
export const Route = createFileRoute("/contacto")({
  head: () =>
    pageHead({
      path: "/contacto",
      locale: getLocale(),
      title: m.contact_title(),
      description: m.contact_description(),
    }),
  component: Contact,
});

function Contact() {
  return (
    <>
      <Hero className="pb-0 md:pb-0" title={m.contact_title()}>
        <p>{m.contact_intro()}</p>
      </Hero>
      <Section>
        {/* Lined up with the hero's column. */}
        <Container>
          <div className="max-w-2xl">
            <LeadForm />
          </div>
        </Container>
      </Section>
    </>
  );
}
