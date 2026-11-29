import { createFileRoute } from "@tanstack/react-router";
import { Container, Section } from "@/components/layout/container";
import { Hero } from "@/components/layout/hero";
import { LeadForm } from "@/components/lead-form";
import { m } from "@/paraglide/messages.js";

// ponytail: the form alone until brief 02 brings the page's copy and the
// contact details; it keeps the form.
export const Route = createFileRoute("/contacto")({
  head: () => ({
    meta: [
      { title: `${m.contact_title()} | ${m.home_title()}` },
      { name: "description", content: m.contact_description() },
    ],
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
