import { createFileRoute } from "@tanstack/react-router";
import { Hero } from "@/components/layout/hero";
import { m } from "@/paraglide/messages.js";

// ponytail: what the lead form's consent links to, until brief 02 writes the
// full LFPDPPP notice; on that merge, keep 02's file.
export const Route = createFileRoute("/aviso-de-privacidad")({
  head: () => ({
    meta: [
      { title: `${m.privacy_title()} | ${m.home_title()}` },
      { name: "description", content: m.privacy_description() },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  return (
    <Hero title={m.privacy_title()}>
      <p>{m.privacy_description()}</p>
      <p>{m.privacy_pending()}</p>
    </Hero>
  );
}
