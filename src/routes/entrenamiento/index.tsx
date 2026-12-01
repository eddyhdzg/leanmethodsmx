import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/entrenamiento/hero-entrenamiento.jpg?w=390;768&quality=35&picture";
import wide from "@/assets/fotos/entrenamiento/hero-entrenamiento.jpg?w=1280;1920&quality=45&picture";
import { TrainingPage } from "@/components/content/training-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** The conference room with the logo on its screen, the page's LCP:
 * preloaded in the head, drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/entrenamiento/")({
  loader: () => loadPage("entrenamiento", ["cohorts", "matrix", "programs"]),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: Entrenamiento,
});

function Entrenamiento() {
  return <TrainingPage data={Route.useLoaderData()} hero={HERO} />;
}
