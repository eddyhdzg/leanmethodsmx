import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead({
      path: "/",
      locale: getLocale(),
      title: m.home_title(),
      description: m.home_description(),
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
