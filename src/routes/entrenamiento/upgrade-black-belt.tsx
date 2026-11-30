import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/entrenamiento/fechas-black-belt.jpg?w=390;768&quality=35&picture";
import wide from "@/assets/fotos/entrenamiento/fechas-black-belt.jpg?w=768;1024&quality=45&picture";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/**
 * The class under the Black Belt sign, the belt the upgrade leads to (it
 * has no photo of its own): the page's LCP, preloaded in the head, drawn
 * by the page.
 */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/entrenamiento/upgrade-black-belt")({
  loader: () => loadPage("upgrade-black-belt", ["cohorts", "programs"]),
  head: ({ loaderData }) =>
    pageHead(loaderData, { course: "upgrade-black-belt", hero: HERO }),
  component: UpgradeBlackBelt,
});

function UpgradeBlackBelt() {
  return (
    <ProgramPage
      data={Route.useLoaderData()}
      hero={HERO}
      slug="upgrade-black-belt"
    />
  );
}
