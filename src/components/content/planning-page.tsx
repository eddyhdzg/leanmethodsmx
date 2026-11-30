import { Band } from "@/components/sections/band";
import { PhotoHero } from "@/components/sections/photo-hero";
import type { LoadedPage } from "@/content/page-data";
import { splitSections, takeParagraphs } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { Inlines } from "./markdown";
import { ColumnMarkdown, StatementSection } from "./page-sections";

/** Links in white text, on navy. */
const ON_BAND = "[&_a]:text-band-foreground";

/**
 * Planeación estratégica, as /consultoria lays out its services: the
 * consulting photo under the page's first line ("Traducir la estrategia en
 * acción."), the rest of the opening on navy, then the five steps of the
 * model, each beside its title with its italic line as the statement, on
 * white and muted in turn. Every word of
 * content/es/planeacion-estrategica.md shows, in its order. Alt text
 * follows the text's language.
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
          <StatementSection section={section} />
        </div>
      ))}
    </article>
  );
}
