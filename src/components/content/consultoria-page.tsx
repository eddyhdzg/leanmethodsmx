import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
import hero from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=640;768;1280;1783&picture";
import profesionista from "@/assets/fotos/consultoria/profesionista.jpg?w=640;1280&picture";
// The MX method photos (the home's tiles) carry a frosted panel over their
// lower half, from row 484 of 1019: the build crops each to the 480 rows
// above it.
import innovacion from "@/assets/fotos/inicio/innovacion-y-diseno.png?w=640;1024&aspect=32:15&position=top&picture";
import leanSixSigma from "@/assets/fotos/inicio/lean-six-sigma.png?w=640;1024&aspect=32:15&position=top&picture";
import planeacion from "@/assets/fotos/inicio/planeacion-estrategica.png?w=640;1024&aspect=32:15&position=top&picture";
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
import type { Locale } from "@/content/schema";
import {
  openingParagraph,
  splitSections,
  takeParagraphs,
} from "@/content/sections";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { Inlines } from "./markdown";
import {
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
 * The `##` sections content/es/consultoria.md holds after the opening,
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
    id: "lean-six-sigma",
    alt: (locale) => m.consulting_lean_six_sigma_alt({}, { locale }),
    source: leanSixSigma,
  },
  {
    id: "todo-es-posible",
    alt: (locale) => m.consulting_possible_alt({}, { locale }),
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

/** The names in the language of the page's text, as the rest of it. */
function MethodIcons({ locale }: Readonly<{ locale: Locale }>) {
  return (
    <Band className="py-16 md:py-20" variant="muted">
      <ul className="grid w-full grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
        {METHODS.map(({ Icon, label }) => (
          <li className="flex flex-col items-center gap-4" key={label()}>
            <Icon />
            <span className="font-ui text-ink text-lg font-medium text-balance">
              {label({}, { locale })}
            </span>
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
 * /consultoria in the US consulting page's order: the meeting photo, the
 * opening in two columns, the four method icons, then each service beside
 * its photo. Every word comes from content/es/consultoria.md; text the
 * layout does not know shows plainly (ExtraLead, OtherSections). Alt text
 * and the method names follow the text's language, `page.locale`.
 */
export function ConsultoriaPage({ data }: Readonly<{ data: LoadedPage }>) {
  const { page } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const {
    rest,
    taken: [subtitle, tagline],
  } = takeParagraphs(lead, 2);
  const find = (id: string) => sections.find((s) => s.heading.id === id);
  const opening = find(OPENING);
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{ alt: m.consulting_hero_alt({}, { locale }), source: hero }}
        subtitle={subtitle ? <Inlines nodes={subtitle} /> : null}
        tagline={tagline ? <Inlines nodes={tagline} /> : null}
        title={page.title}
        tone="overlay"
      />
      <ExtraLead blocks={rest} />
      {opening ? <StatementSection section={opening} /> : null}
      <MethodIcons locale={locale} />
      {BANDS.map((band, index) => {
        const section = find(band.id);
        if (!section) {
          return null;
        }
        const { opening: statement, rest: body } = openingParagraph(
          section.blocks
        );
        return (
          <ImageText
            className={cn(band.muted && "bg-muted")}
            id={band.id}
            image={{ alt: band.alt(locale), source: band.source }}
            key={band.id}
            reverse={index % 2 === 1}
            statement={statement ? <Inlines nodes={statement} /> : null}
            title={section.heading.text}
          >
            <BandText blocks={body} />
          </ImageText>
        );
      })}
      <OtherSections
        sections={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
      />
    </article>
  );
}
