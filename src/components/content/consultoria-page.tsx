import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
import profesionista from "@/assets/fotos/consultoria/profesionista.jpg?w=640;768;1280&quality=40&picture";
// The MX method photos (the home's tiles) carry a frosted panel over their
// lower half, from row 484 of 1019: the build crops each to the 480 rows
// above it.
import innovacion from "@/assets/fotos/inicio/innovacion-y-diseno.png?w=640;768;1024&aspect=32:15&position=top&quality=30&picture";
import planeacion from "@/assets/fotos/inicio/planeacion-estrategica.png?w=640;768;1024&aspect=32:15&position=top&quality=30&picture";
import { Band } from "@/components/sections/band";
import { ImageText } from "@/components/sections/image-text";
import { MethodIcon } from "@/components/sections/method-icons";
import { METHODS } from "@/components/sections/methods";
import { PhotoHero } from "@/components/sections/photo-hero";
import type { Block, ListItem } from "@/content/markdown";
import type { LoadedPage } from "@/content/page-data";
import type { Locale } from "@/content/schema";
import {
  openingParagraph,
  splitSections,
  takeParagraphs,
} from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";
import { Inlines } from "./markdown";
import {
  BelowTheFold,
  ColumnMarkdown,
  ExtraLead,
  OtherSections,
  StatementSection,
} from "./page-sections";

const OPENING = "cada-problema-requiere-una-solucion-a-la-medida";

interface PhotoBand {
  /** In the language of the page's text (`page.locale`). */
  alt: (locale: Locale) => string;
  /** The section's heading id. */
  id: string;
  /** On the muted tint rather than white. */
  muted?: boolean;
  source: Picture;
}

/**
 * The `##` sections content/{es,en}/consultoria.md hold after the opening
 * (by their id in content/sources.json, the same in both languages),
 * each beside its photo, the side alternating. A section this list misses
 * still shows, as a plain band (OtherSections).
 */
const BANDS: readonly PhotoBand[] = [
  {
    id: "planeacion-estrategica",
    alt: (locale) => m.consulting_planning_alt({}, { locale }),
    source: planeacion,
  },
  {
    id: "innovacion-y-diseno",
    alt: (locale) => m.consulting_innovation_alt({}, { locale }),
    source: innovacion,
  },
  {
    id: "todo-es-posible",
    alt: (locale) => m.consulting_possible_alt({}, { locale }),
    source: profesionista,
    muted: true,
  },
];
const LAID_OUT = new Set([OPENING, ...BANDS.map((band) => band.id)]);

/** Where each method has its section (its heading's id). */
const PLANNING = "/consultoria/planeacion-estrategica";

/**
 * The business transformation model's five methods, as the MX page lists
 * them: each its MX icon over its name, a link to its section on
 * Planeación estratégica. Two across on a phone (the last centered),
 * three on a tablet, the five in one row from 1024 px. The names are in
 * the language of the page's text, as the rest of it. The icons are lazy
 * images, 2 KB at most.
 */
function MethodRow({ locale }: Readonly<{ locale: Locale }>) {
  return (
    <Band className="py-16 md:py-20" variant="muted">
      <ul className="flex w-full flex-wrap justify-center gap-x-6 gap-y-10">
        {METHODS.map((method) => (
          <li
            className="basis-[calc(50%-0.75rem)] md:basis-48 lg:flex-1 lg:basis-0"
            key={method.id}
          >
            <a
              className="group focus-visible:ring-ring flex flex-col items-center gap-4 rounded-md focus-visible:ring-3 focus-visible:outline-hidden"
              href={localizeHref(`${PLANNING}#${method.id}`)}
            >
              <MethodIcon icon={method.icon} />
              <span className="font-ui text-ink text-lg font-medium text-balance underline-offset-4 group-hover:underline">
                {method.label({}, { locale })}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </Band>
  );
}

/**
 * A list as the US page's steps, an arrow after each as it draws them:
 * Alinear › Diseñar › Desplegar › Mantener ›.
 */
function ChevronRow({ items }: Readonly<{ items: ListItem[] }>) {
  return (
    <ul className="font-ui text-ink my-6 flex flex-wrap gap-x-4 gap-y-3 text-xl font-medium">
      {items.map((item) => (
        <li className="flex items-center gap-1" key={item.key}>
          <Inlines nodes={item.children} />
          <ChevronRightIcon
            aria-hidden
            className="text-brand-steel size-5 shrink-0"
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * A band's text after its statement: Markdown, a flat list as a chevron
 * row. A list with sub-items stays a list, so none of them goes missing.
 */
function BandText({ blocks }: Readonly<{ blocks: Block[] }>) {
  const at = blocks.findIndex(
    (block) =>
      block.type === "list" && block.items.every((i) => i.items.length === 0)
  );
  const list = blocks[at];
  if (list?.type !== "list") {
    return <ColumnMarkdown blocks={blocks} />;
  }
  return (
    <>
      <ColumnMarkdown blocks={blocks.slice(0, at)} />
      <ChevronRow items={list.items} />
      <BandText blocks={blocks.slice(at + 1)} />
    </>
  );
}

/**
 * /consultoria in the US consulting page's order: the MX kayak photo, the
 * opening in two columns, the five methods, then each service beside its
 * photo. Every word comes from content/{es,en}/consultoria.md; text the layout
 * does not know shows plainly (ExtraLead, OtherSections). Alt text and the
 * method names follow the text's language, `page.locale`.
 */
export function ConsultoriaPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { page } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const {
    rest,
    taken: [subtitle, tagline],
  } = takeParagraphs(lead, 2);
  const find = (id: string) => sections.find((s) => s.heading.id === id);
  const opening = find(OPENING);
  const others = sections.filter((s) => !LAID_OUT.has(s.heading.id));
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{
          alt: m.consulting_hero_alt({}, { locale }),
          phone: hero.phone,
          source: hero.wide,
        }}
        subtitle={subtitle ? <Inlines nodes={subtitle} /> : null}
        tagline={tagline ? <Inlines nodes={tagline} /> : null}
        title={page.title}
        tone="overlay"
      />
      <ExtraLead blocks={rest} />
      {opening ? <StatementSection section={opening} /> : null}
      <MethodRow locale={locale} />
      {BANDS.map((band, index) => {
        const section = find(band.id);
        if (!section) {
          return null;
        }
        const { opening: statement, rest: body } = openingParagraph(
          section.blocks
        );
        // Each band apart: the first starts a phone screen and more below
        // the opening, out of the first layout.
        return (
          <BelowTheFold height={700} key={band.id}>
            <ImageText
              className={cn(band.muted && "bg-muted")}
              id={band.id}
              image={{ alt: band.alt(locale), source: band.source }}
              reverse={index % 2 === 1}
              statement={statement ? <Inlines nodes={statement} /> : null}
              title={section.heading.text}
            >
              <BandText blocks={body} />
            </ImageText>
          </BelowTheFold>
        );
      })}
      {others.length > 0 ? (
        <BelowTheFold height={700}>
          <OtherSections sections={others} />
        </BelowTheFold>
      ) : null}
    </article>
  );
}
