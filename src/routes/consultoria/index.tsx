import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/consultoria/")({
  head: () =>
    pageHead({
      path: "/consultoria",
      locale: getLocale(),
      title: m.nav_consulting(),
      description: m.consulting_description(),
    }),
  component: Consultoria,
});

function Consultoria() {
  return <ComingSoon title={m.nav_consulting()} />;
}
