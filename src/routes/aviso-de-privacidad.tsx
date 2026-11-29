import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { m } from "@/paraglide/messages.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/aviso-de-privacidad")({
  head: () => ({
    meta: [
      { title: `${m.footer_privacy()} | ${m.home_title()}` },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: AvisoDePrivacidad,
});

function AvisoDePrivacidad() {
  return <ComingSoon title={m.footer_privacy()} />;
}
