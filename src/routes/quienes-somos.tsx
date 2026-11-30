import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/quienes-somos/hero-quienes-somos.jpg?w=390;768&quality=35&picture";
import wide from "@/assets/fotos/quienes-somos/hero-quienes-somos.jpg?w=1280;1920&quality=45&picture";
import { QuienesSomosPage } from "@/components/content/quienes-somos-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** The climber, the page's LCP: preloaded in the head, drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/quienes-somos")({
  loader: () => loadPage("quienes-somos", ["testimonials"]),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: QuienesSomos,
});

function QuienesSomos() {
  return <QuienesSomosPage data={Route.useLoaderData()} hero={HERO} />;
}
