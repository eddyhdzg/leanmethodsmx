import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
// The cards ask for the same files as a program page's phone hero
// (src/routes/entrenamiento/*.tsx), so one visit caches the other's.
import blackBelt from "@/assets/fotos/entrenamiento/fechas-black-belt.jpg?w=390;768&quality=35&picture";
import champion from "@/assets/fotos/entrenamiento/fechas-champion.jpg?w=390;768&quality=35&picture";
import greenBelt from "@/assets/fotos/entrenamiento/fechas-green-belt.jpg?w=390;768&quality=35&picture";
import masterBlackBelt from "@/assets/fotos/entrenamiento/fechas-master-black-belt.jpg?w=390;768&quality=35&picture";
import yellowBelt from "@/assets/fotos/entrenamiento/fechas-yellow-belt.jpg?w=390;768&quality=35&picture";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { buttonVariants } from "@/components/ui/button-variants";
import type { Locale, Program } from "@/content/schema";
import { modalityText } from "@/lib/format";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";
import { beltPhotoAlt, photoSlug } from "./belt-photo";

/** The cards' photos, by the belt printed on each. */
const BELT_PHOTOS: Readonly<Record<string, Picture>> = {
  champion,
  "yellow-belt": yellowBelt,
  "green-belt": greenBelt,
  "black-belt": blackBelt,
  "master-black-belt": masterBlackBelt,
};

/**
 * A card's width: three across the page column from 1024 px (Container:
 * 72rem at most, 24 px gutters and gaps), two from 640 px, the column's
 * width below.
 */
const CARD_SIZES =
  "(min-width: 1152px) 352px, (min-width: 1024px) calc((100vw - 96px) / 3), (min-width: 640px) calc(50vw - 36px), calc(100vw - 32px)";

/**
 * A certification as the MX cards show it: its belt's photo, "Certificación
 * Green Belt", its modality, the first sentence of its page, and the pill
 * to that page. The pills all read "Entrenamiento", so each one's name
 * adds the program.
 */
function CertificationCard({
  locale,
  program,
  programs,
}: Readonly<{ locale: Locale; program: Program; programs: Program[] }>) {
  const photo = BELT_PHOTOS[photoSlug(program.slug)];
  const title = m.program_link({ name: program.name });
  return (
    <article className="bg-card text-card-foreground flex h-full flex-col overflow-hidden rounded-md shadow-xl">
      {photo ? (
        <ResponsiveImage
          alt={beltPhotoAlt(programs, program.slug, locale)}
          className="aspect-video h-auto w-full object-cover"
          sizes={CARD_SIZES}
          source={photo}
        />
      ) : null}
      <div className="flex flex-1 flex-col items-center gap-3 px-6 pt-6 pb-8 text-center">
        <h3 className="font-ui text-statement text-2xl font-medium text-balance">
          {title}
        </h3>
        <p className="font-ui text-ink font-medium">
          {modalityText(program.modalities)}
        </p>
        <p className="text-muted-foreground" lang={HTML_LANG[locale]}>
          {program.summary}
        </p>
        <a
          aria-label={m.program_card_link_label({ name: program.name })}
          // It navigates, so it stays an <a>, styled as the brand pill.
          className={buttonVariants({ variant: "brand", className: "mt-auto" })}
          href={localizeHref(`/entrenamiento/${program.slug}`)}
        >
          {m.program_card_link()}
          <ChevronRightIcon aria-hidden />
        </a>
      </div>
    </article>
  );
}

/**
 * "Explora las certificaciones disponibles": a card per program, on
 * /entrenamiento and ¿Qué programa elegir?.
 */
export function CertificationCards({
  locale,
  programs,
}: Readonly<{ locale: Locale; programs: Program[] }>) {
  return (
    <section
      aria-labelledby="certificaciones"
      className="bg-muted py-16 md:py-24"
    >
      <Container className="flex flex-col gap-10">
        <h2
          className="font-title-caps text-primary scroll-mt-24 text-center text-balance hyphens-manual"
          id="certificaciones"
        >
          {m.programs_title()}
        </h2>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {programs.map((program) => (
            <li key={program.slug}>
              <CertificationCard
                locale={locale}
                program={program}
                programs={programs}
              />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
