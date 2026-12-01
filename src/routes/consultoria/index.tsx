import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=390;768&quality=25&picture";
import wide from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=768;1024&quality=45&picture";
import { ConsultoriaPage } from "@/components/content/consultoria-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/**
 * The MX kayak photo, the page's LCP: preloaded in the head, drawn by the
 * page. 1024 px is the largest MX has.
 */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/consultoria/")({
  loader: () => loadPage("consultoria"),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: Consultoria,
});

function Consultoria() {
  return <ConsultoriaPage data={Route.useLoaderData()} hero={HERO} />;
}
