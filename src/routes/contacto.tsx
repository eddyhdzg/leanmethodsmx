import { createFileRoute } from "@tanstack/react-router";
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
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-6 py-16">
      <div className="grid gap-3">
        <h1 className="font-display text-primary text-4xl italic sm:text-5xl">
          {m.contact_title()}
        </h1>
        <p className="text-muted-foreground text-lg">{m.contact_intro()}</p>
      </div>
      <LeadForm />
    </main>
  );
}
