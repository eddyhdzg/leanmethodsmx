import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { m } from "@/paraglide/messages.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/consultoria/")({
  head: () => ({
    meta: [
      { title: `${m.nav_consulting()} | ${m.home_title()}` },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: Consultoria,
});

function Consultoria() {
  return <ComingSoon title={m.nav_consulting()} />;
}
