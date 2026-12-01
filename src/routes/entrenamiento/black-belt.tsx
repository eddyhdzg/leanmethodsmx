import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/entrenamiento/fechas-black-belt.jpg?w=390;768&quality=35&picture";
import wide from "@/assets/fotos/entrenamiento/fechas-black-belt.jpg?w=768;1024&quality=45&picture";
import { ProgramPage } from "@/components/content/program-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** The class under the Black Belt sign, the page's LCP: preloaded in the
 * head, drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/entrenamiento/black-belt")({
  loader: () => loadPage("black-belt", ["cohorts", "programs"]),
  head: ({ loaderData }) =>
    pageHead(loaderData, { course: "black-belt", hero: HERO }),
  component: BlackBelt,
});

function BlackBelt() {
  return (
    <ProgramPage data={Route.useLoaderData()} hero={HERO} slug="black-belt" />
  );
}
