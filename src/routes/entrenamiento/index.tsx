import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { m } from "@/paraglide/messages.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/entrenamiento/")({
  head: () => ({
    meta: [
      { title: `${m.nav_training()} | ${m.home_title()}` },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: Entrenamiento,
});

function Entrenamiento() {
  return <ComingSoon title={m.nav_training()} />;
}
