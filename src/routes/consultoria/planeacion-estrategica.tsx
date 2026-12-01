import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=390;768&quality=25&picture";
import wide from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=768;1024&quality=45&picture";
import { PlanningPage } from "@/components/content/planning-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** /consultoria's kayak photo, the same files, the page's LCP: preloaded in
 * the head, drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/consultoria/planeacion-estrategica")({
  loader: () => loadPage("planeacion-estrategica"),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: PlaneacionEstrategica,
});

function PlaneacionEstrategica() {
  return <PlanningPage data={Route.useLoaderData()} hero={HERO} />;
}
