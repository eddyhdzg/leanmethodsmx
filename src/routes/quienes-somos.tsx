import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { m } from "@/paraglide/messages.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/quienes-somos")({
  head: () => ({
    meta: [
      { title: `${m.nav_about()} | ${m.home_title()}` },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: QuienesSomos,
});

function QuienesSomos() {
  return <ComingSoon title={m.nav_about()} />;
}
