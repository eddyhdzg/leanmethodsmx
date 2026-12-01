import { Container } from "@/components/layout/container";
import { Band } from "@/components/sections/band";
import { PhotoHero } from "@/components/sections/photo-hero";
import { SplitStatement } from "@/components/sections/split-statement";
import type { LoadedPage } from "@/content/page-data";
import { splitSections } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { UpcomingCohorts } from "./cohorts";
import { ColumnMarkdown, ExtraLead } from "./page-sections";

/**
 * The training calendar: the photo the MX dates page bannered (the contact
 * hero is its full size), every upcoming date from the Sheet (or "Próximas
 * fechas: contáctanos"), then the page's sections: the first beside its
 * title, the rest as muted bands. Every word of content/{es,en}/calendario.md
 * shows, in its order. Alt text follows the text's language.
 */
export function CalendarPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { cohorts, page, programs } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const [first, ...rest] = sections;
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{
          alt: m.contact_hero_alt({}, { locale }),
          phone: hero.phone,
          source: hero.wide,
        }}
        title={page.title}
        tone="overlay"
      />
      <ExtraLead blocks={lead} />
      <section aria-labelledby="proximas-fechas" className="py-16 md:py-24">
        <Container className="flex flex-col gap-6">
          <h2
            className="font-title-caps text-primary scroll-mt-24 text-balance"
            id="proximas-fechas"
          >
            {m.cohorts_title()}
          </h2>
          <UpcomingCohorts cohorts={cohorts} programs={programs} />
        </Container>
      </section>
      {first ? (
        <div className="bg-muted">
          <SplitStatement id={first.heading.id} title={first.heading.text}>
            <ColumnMarkdown blocks={first.blocks} />
          </SplitStatement>
        </div>
      ) : null}
      {rest.map((section) => (
        <Band
          className="py-16 md:py-24"
          id={section.heading.id}
          key={section.heading.key}
          title={section.heading.text}
        >
          <ColumnMarkdown
            blocks={section.blocks}
            className="text-muted-foreground max-w-3xl text-lg"
          />
        </Band>
      ))}
    </article>
  );
}
