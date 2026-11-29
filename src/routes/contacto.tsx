import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { m } from "@/paraglide/messages.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/contacto")({
  head: () => ({
    meta: [
      { title: `${m.nav_contact()} | ${m.home_title()}` },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: Contacto,
});

function Contacto() {
  return <ComingSoon title={m.nav_contact()} />;
}
