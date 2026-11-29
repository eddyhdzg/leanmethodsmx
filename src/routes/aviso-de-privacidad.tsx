import { createFileRoute } from "@tanstack/react-router";
import { m } from "@/paraglide/messages.js";

// ponytail: a stub so the lead form's consent link resolves (and prerender,
// which crawls every link, passes). Brief 02 replaces it with the full
// LFPDPPP notice; on that merge, keep 02's file.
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
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <h1 className="font-display text-primary text-4xl italic sm:text-5xl">
        {m.privacy_title()}
      </h1>
      <p className="text-lg">{m.privacy_description()}</p>
      <p className="text-muted-foreground">{m.privacy_pending()}</p>
    </main>
  );
}
