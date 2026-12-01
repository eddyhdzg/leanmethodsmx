import type { Picture } from "vite-imagetools";
// Drawn on transparency in gray and black: on white, so they read on dark
// and in the lightbox too.
import matrizX from "@/assets/fotos/planeacion-estrategica/matriz-x.png?flatten&background=white&format=webp&lossless&picture";
import transformacion from "@/assets/fotos/planeacion-estrategica/transformacion-breakthrough.png?flatten&background=white&format=webp&lossless&picture";
import triangulo from "@/assets/fotos/planeacion-estrategica/triangulo-de-liderazgo.png?flatten&background=white&format=webp&lossless&picture";
import { Band } from "@/components/sections/band";
import { MethodIcon } from "@/components/sections/method-icons";
import { METHODS } from "@/components/sections/methods";
import { PhotoHero } from "@/components/sections/photo-hero";
import type { LoadedPage } from "@/content/page-data";
import type { Locale } from "@/content/schema";
import type { Section } from "@/content/sections";
import { splitSections, takeParagraphs } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { Inlines } from "./markdown";
import { ColumnMarkdown, StatementSection } from "./page-sections";
import { ZoomableImage } from "./zoomable-image";

/** Links in white text, on navy. */
const ON_BAND = "[&_a]:text-band-foreground";

/**
 * The MX page's three BMGI diagrams, each in its method's section (by the
 * heading's id). The MX files are the largest there are, 357 to 570 px
 * wide, so the page shows each at its natural size at most, and the
 * lightbox opens the same lossless WebP: no second download.
 */
const DIAGRAMS: readonly {
  alt: typeof m.planning_x_matrix_alt;
  caption?: typeof m.planning_x_matrix_caption;
  id: string;
  source: Picture;
}[] = [
  {
    id: "planificacion-estrategica",
    alt: m.planning_x_matrix_alt,
    caption: m.planning_x_matrix_caption,
    source: matrizX,
  },
  {
    id: "implementacion-y-transformacion",
    alt: m.planning_breakthrough_alt,
    source: transformacion,
  },
  { id: "gestion-diaria", alt: m.planning_triangle_alt, source: triangulo },
];

/**
 * A step of the model as a two-column section: its MX icon over its title,
 * its italic line as the statement, its text, and its diagram if MX shows
 * one, which opens full size in the lightbox. Alt text follows the text's
 * language; the X-Matrix's caption is BMGI's English name for it.
 */
function MethodSection({
  locale,
  section,
}: Readonly<{ locale: Locale; section: Section }>) {
  const method = METHODS.find((item) => item.id === section.heading.id);
  const diagram = DIAGRAMS.find((item) => item.id === section.heading.id);
  return (
    <StatementSection
      icon={method ? <MethodIcon icon={method.icon} /> : null}
      section={section}
    >
      {diagram ? (
        <figure
          className="mt-8"
          style={{ maxWidth: `${diagram.source.img.w}px` }}
        >
          <ZoomableImage
            alt={diagram.alt({}, { locale })}
            // These draw to their corners (the triangle's caption, the
            // X-Matrix's legend): the zoom badge sits in a strip under
            // the drawing instead of on it.
            className="pb-12"
            full={{
              src: diagram.source.img.src,
              width: diagram.source.img.w,
              height: diagram.source.img.h,
            }}
            sizes={`${diagram.source.img.w}px`}
            source={diagram.source}
          />
          {diagram.caption ? (
            // Up in the badge's strip, on its left.
            <figcaption className="-mt-9 pr-14 text-sm italic" lang="en">
              {diagram.caption({}, { locale })}
            </figcaption>
          ) : null}
        </figure>
      ) : null}
    </StatementSection>
  );
}

/**
 * Planeación estratégica, as /consultoria lays out its services: the MX
 * kayak photo under the page's first line ("Traducir la estrategia en
 * acción."), the rest of the opening on navy, then the five steps of the
 * model, each beside its title and MX icon with its italic line as the
 * statement, on white and muted in turn, three with MX's diagrams. Every
 * word of content/{es,en}/planeacion-estrategica.md shows, in its order. Alt
 * text follows the text's language.
 */
export function PlanningPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { page } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const {
    rest,
    taken: [subtitle],
  } = takeParagraphs(lead, 1);
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{
          alt: m.consulting_hero_alt({}, { locale }),
          phone: hero.phone,
          source: hero.wide,
        }}
        subtitle={subtitle ? <Inlines nodes={subtitle} /> : null}
        title={page.title}
        tone="overlay"
      />
      {rest.length > 0 ? (
        <Band variant="navy">
          <ColumnMarkdown
            blocks={rest}
            className={cn("max-w-3xl text-xl text-balance", ON_BAND)}
          />
        </Band>
      ) : null}
      {sections.map((section, index) => (
        <div
          className={cn(index % 2 === 1 && "bg-muted")}
          key={section.heading.key}
        >
          <MethodSection locale={locale} section={section} />
        </div>
      ))}
    </article>
  );
}
