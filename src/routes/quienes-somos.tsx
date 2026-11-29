import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/quienes-somos")({
  head: () =>
    pageHead({
      path: "/quienes-somos",
      locale: getLocale(),
      title: m.nav_about(),
      description: m.about_description(),
    }),
  component: QuienesSomos,
});

function QuienesSomos() {
  return <ComingSoon title={m.nav_about()} />;
}
