import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/entrenamiento/hero-entrenamiento.jpg?w=390;768&quality=35&picture";
import wide from "@/assets/fotos/entrenamiento/hero-entrenamiento.jpg?w=1280;1920&quality=45&picture";
import { ChooseProgramPage } from "@/components/content/choose-program-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** /entrenamiento's conference room, the same files, the page's LCP:
 * preloaded in the head, drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/entrenamiento/que-programa-elegir")({
  loader: () => loadPage("que-programa-elegir", ["matrix", "programs"]),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: QueProgramaElegir,
});

function QueProgramaElegir() {
  return <ChooseProgramPage data={Route.useLoaderData()} hero={HERO} />;
}
