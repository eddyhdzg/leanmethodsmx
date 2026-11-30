import { Band } from "@/components/sections/band";
import { PhotoHero } from "@/components/sections/photo-hero";
import type { LoadedPage } from "@/content/page-data";
import type { Section } from "@/content/sections";
import { splitSections, takeParagraphs } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { LazyTrainingEnd, LazyTrainingMiddle } from "./lazy-training-blocks";
import { Inlines } from "./markdown";
import { BelowTheFold, ColumnMarkdown, ExtraLead } from "./page-sections";

/** Links in white text, on navy. */
const ON_BAND = "[&_a]:text-band-foreground";

/**
 * The `##` sections content/es/entrenamiento.md holds, by heading id. A
 * section this list misses still shows: as figures when it is a list of
 * them, else as a plain band.
 */
const CALL = "conviertete-en-un-profesionista-de-alto-valor";
const MODES = "modalidades";
const LAID_OUT = new Set([CALL, MODES]);

/** "Conviértete en un profesionista de alto valor" on navy. */
function Call({ section }: Readonly<{ section: Section }>) {
  return (
    <Band
      id={section.heading.id}
      // No hyphens: balanced over three lines on a phone, "PROFESIONISTA"
      // broke in two though it fits a line whole.
      title={<span className="hyphens-manual">{section.heading.text}</span>}
      variant="navy"
    >
      <ColumnMarkdown
        blocks={section.blocks}
        className={cn("max-w-3xl text-xl text-balance", ON_BAND)}
      />
    </Band>
  );
}

/**
 * /entrenamiento as section D lays it out, in the MX page's words: the
 * conference room under "Consulte nuestros entrenamientos", "Conviértete en
 * un profesionista de alto valor" on navy, the two modalities as photos,
 * the trained people's figures, the program table, a card per
 * certification ("Explora las certificaciones disponibles"), then
 * "Próximos entrenamientos". Every word of content/es/entrenamiento.md
 * shows, in its order; text the layout does not know shows plainly
 * (ExtraLead, MoreSections). The programs, cohorts, table and figures are
 * the Sheet's and content/'s. Alt text follows the text's language,
 * `page.locale`: Spanish while /en shows the Spanish page.
 */
export function TrainingPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { cohorts, matrix, page, programs, stats } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const {
    rest,
    taken: [tagline],
  } = takeParagraphs(lead, 1);
  const find = (id: string) => sections.find((s) => s.heading.id === id);
  const call = find(CALL);
  const modes = find(MODES);
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{
          alt: m.training_hero_alt({}, { locale }),
          phone: hero.phone,
          source: hero.wide,
        }}
        tagline={tagline ? <Inlines nodes={tagline} /> : null}
        title={page.title}
        tone="overlay"
      />
      <ExtraLead blocks={rest} />
      {call ? <Call section={call} /> : null}
      <BelowTheFold height={2200}>
        <LazyTrainingMiddle
          locale={locale}
          matrix={matrix}
          modes={modes}
          others={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
          stats={stats}
        />
      </BelowTheFold>
      <BelowTheFold height={2000}>
        <LazyTrainingEnd
          cohorts={cohorts}
          locale={locale}
          programs={programs}
        />
      </BelowTheFold>
    </article>
  );
}
