import { createFileRoute } from "@tanstack/react-router";
import phone from "@/assets/fotos/contacto/hero-contacto.jpg?w=390;768&quality=40&picture";
import wide from "@/assets/fotos/contacto/hero-contacto.jpg?w=1280;1920&quality=45&picture";
import { ContactPage } from "@/components/content/contact-page";
import { loadPage, pageHead } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";

/** The executive at the office window, the page's LCP: preloaded in the
 * head, drawn by the page. */
const HERO: HeroPhoto = { phone, wide };

export const Route = createFileRoute("/contacto")({
  loader: () => loadPage("contacto"),
  head: ({ loaderData }) => pageHead(loaderData, { hero: HERO }),
  component: Contacto,
});

/** The hero, the lead form (brief 04) and the PUBLIC_CONTACT block. */
function Contacto() {
  return <ContactPage data={Route.useLoaderData()} hero={HERO} />;
}
