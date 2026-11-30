import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
import hero from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=640;1280;1783&picture";
import profesionista from "@/assets/fotos/consultoria/profesionista.jpg?w=640;1280&picture";
import innovacion from "@/assets/fotos/inicio/innovacion-y-diseno.png?w=640;1024&picture";
import leanSixSigma from "@/assets/fotos/inicio/lean-six-sigma.png?w=640;1024&picture";
import planeacion from "@/assets/fotos/inicio/planeacion-estrategica.png?w=640;1024&picture";
import { Band } from "@/components/sections/band";
import { ImageText } from "@/components/sections/image-text";
import {
  BuildingStrategyIcon,
  DailyManagementIcon,
  ImplementationIcon,
  StrategicThinkingIcon,
} from "@/components/sections/method-icons";
import { PhotoHero } from "@/components/sections/photo-hero";
import type { Block, ListItem } from "@/content/markdown";
import type { LoadedPage } from "@/content/page-data";
import {
  openingParagraph,
  paragraphs,
  splitSections,
} from "@/content/sections";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { Inlines, Markdown } from "./markdown";
import { COLUMN_TEXT, OtherSections, StatementSection } from "./page-sections";

/**
 * The MX method photos (the home's tiles) carry a frosted panel over
 * their lower half, from row 484 of 1019: a band shows the 478 rows above
 * it, 2.14:1.
 */
const ABOVE_THE_PANEL = "aspect-[2.14] object-cover object-top";

const OPENING = "cada-problema-requiere-una-solucion-a-la-medida";

interface PhotoBand {
  alt: () => string;
  /** The photo's crop. */
  crop?: string;
  /** The section's heading id. */
  id: string;
  /** On the muted tint rather than white. */
  muted?: boolean;
  source: Picture;
}

/**
 * The `##` sections content/es/consultoria.md holds after the opening,
 * each beside its photo, the side alternating. A section this list misses
 * still shows, as a plain band (OtherSections).
 */
const BANDS: readonly PhotoBand[] = [
  {
    id: "planeacion-estrategica",
    alt: m.consulting_planning_alt,
    source: planeacion,
    crop: ABOVE_THE_PANEL,
  },
  {
    id: "innovacion-y-diseno",
    alt: m.consulting_innovation_alt,
    source: innovacion,
    crop: ABOVE_THE_PANEL,
  },
  {
    id: "lean-six-sigma",
    alt: m.consulting_lean_six_sigma_alt,
    source: leanSixSigma,
    crop: ABOVE_THE_PANEL,
  },
  {
    id: "todo-es-posible",
    alt: m.consulting_possible_alt,
    source: profesionista,
    muted: true,
  },
];
const LAID_OUT = new Set([OPENING, ...BANDS.map((band) => band.id)]);

/**
 * The business transformation model's four methods, as the US consulting
 * page shows them, under the names /consultoria/planeacion-estrategica
 * gives them.
 */
const METHODS = [
  { Icon: StrategicThinkingIcon, label: m.method_strategic_thinking },
  { Icon: BuildingStrategyIcon, label: m.method_building_strategy },
  { Icon: ImplementationIcon, label: m.method_implementation },
  { Icon: DailyManagementIcon, label: m.method_daily_management },
];

function MethodIcons() {
  return (
    <Band className="py-16 md:py-20" variant="muted">
      <ul className="grid w-full grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
        {METHODS.map(({ Icon, label }) => (
          <li className="flex flex-col items-center gap-4" key={label()}>
            <Icon />
            <span className="font-ui text-ink text-lg font-medium text-balance">
              {label()}
            </span>
          </li>
        ))}
      </ul>
    </Band>
  );
}

/** A list as the US page's steps: Alinear › Diseñar › Desplegar › Mantener. */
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

/** A band's text after its statement: Markdown, its lists as chevron rows. */
function BandText({ blocks }: Readonly<{ blocks: Block[] }>) {
  const at = blocks.findIndex((block) => block.type === "list");
  const list = blocks[at];
  if (list?.type !== "list") {
    return <Markdown blocks={blocks} className={COLUMN_TEXT} />;
  }
  return (
    <>
      <Markdown blocks={blocks.slice(0, at)} className={COLUMN_TEXT} />
      <ChevronRow items={list.items} />
      <BandText blocks={blocks.slice(at + 1)} />
    </>
  );
}

/**
 * /consultoria in the US consulting page's order: the meeting photo, the
 * opening in two columns, the four method icons, then each service beside
 * its photo. Every word comes from content/es/consultoria.md; a section
 * the layout does not know shows as a plain band at the end.
 */
export function ConsultoriaPage({ data }: Readonly<{ data: LoadedPage }>) {
  const { page } = data;
  const { lead, sections } = splitSections(page.blocks);
  const [subtitle, tagline] = paragraphs(lead);
  const find = (id: string) => sections.find((s) => s.heading.id === id);
  const opening = find(OPENING);
  return (
    <article lang={HTML_LANG[page.locale]}>
      <PhotoHero
        image={{ alt: m.consulting_hero_alt(), source: hero }}
        subtitle={subtitle ? <Inlines nodes={subtitle} /> : null}
        tagline={tagline ? <Inlines nodes={tagline} /> : null}
        title={page.title}
        tone="overlay"
      />
      {opening ? <StatementSection section={opening} /> : null}
      <MethodIcons />
      {BANDS.map((band, index) => {
        const section = find(band.id);
        if (!section) {
          return null;
        }
        const { opening: statement, rest } = openingParagraph(section.blocks);
        return (
          <ImageText
            className={cn(band.muted && "bg-muted")}
            id={band.id}
            image={{
              alt: band.alt(),
              className: band.crop,
              source: band.source,
            }}
            key={band.id}
            reverse={index % 2 === 1}
            statement={statement ? <Inlines nodes={statement} /> : null}
            title={section.heading.text}
          >
            <BandText blocks={rest} />
          </ImageText>
        );
      })}
      <OtherSections
        sections={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
      />
    </article>
  );
}
