import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/contacto/hero-contacto.jpg?w=390;768&quality=40&picture";
import wide from "@/assets/fotos/contacto/hero-contacto.jpg?w=1280;1920&quality=45&picture";
import { CalendarPage } from "@/components/content/calendar-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/**
 * The photo the MX dates page bannered (its 1024 px crop): /contacto's
 * hero, the same files, the page's LCP: preloaded in the head, drawn by
 * the page.
 */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/entrenamiento/calendario")({
  loader: () => loadPage("calendario", ["cohorts", "programs"]),
  head: ({ loaderData }) => pageHead(loaderData, { events: true, hero: HERO }),
  component: Calendario,
});

function Calendario() {
  return <CalendarPage data={Route.useLoaderData()} hero={HERO} />;
}
