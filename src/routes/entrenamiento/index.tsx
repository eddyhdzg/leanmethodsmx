import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/coming-soon";
import { pageHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

// A placeholder until brief 02 writes this page.
export const Route = createFileRoute("/entrenamiento/")({
  head: () =>
    pageHead({
      path: "/entrenamiento",
      locale: getLocale(),
      title: m.nav_training(),
      description: m.training_description(),
    }),
  component: Entrenamiento,
});

function Entrenamiento() {
  return <ComingSoon title={m.nav_training()} />;
}
