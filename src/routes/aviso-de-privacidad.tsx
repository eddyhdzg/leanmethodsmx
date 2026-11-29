import { createFileRoute } from "@tanstack/react-router";
import { Hero } from "@/components/layout/hero";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

// ponytail: what the lead form's consent links to, until brief 02 writes the
// full LFPDPPP notice; on that merge, keep 02's file.
export const Route = createFileRoute("/aviso-de-privacidad")({
  head: () =>
    pageHead({
      path: "/aviso-de-privacidad",
      locale: getLocale(),
      title: m.privacy_title(),
      description: m.privacy_description(),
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
