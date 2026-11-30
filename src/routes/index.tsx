import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/inicio/hero-consultoria.jpg?w=390;768&quality=40&picture";
import wide from "@/assets/fotos/inicio/hero-consultoria.jpg?w=1280;1600&quality=45&picture";
import { HomePage } from "@/components/content/home-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** The man looking at the horizon, the page's LCP: preloaded in the head,
 * drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/")({
  loader: () => loadPage("inicio", ["testimonials"]),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: Home,
});

function Home() {
  return <HomePage data={Route.useLoaderData()} hero={HERO} />;
}
