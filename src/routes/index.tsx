import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: m.home_title() },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <ComingSoon title={m.home_tagline()}>
      <p>{m.home_description()}</p>
      <p>{m.home_status()}</p>
    </ComingSoon>
  );
}
