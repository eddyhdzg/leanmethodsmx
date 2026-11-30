import { Container } from "@/components/layout/container";
import { LazyLeadForm } from "@/components/lazy-lead-form";
import { PhotoHero } from "@/components/sections/photo-hero";
import type { LoadedPage } from "@/content/page-data";
import type { Section } from "@/content/sections";
import { splitSections } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import type { LeadProgram } from "@/lib/lead-schema";
import { m } from "@/paraglide/messages.js";
import { beltPhotoAlt } from "./belt-photo";
import { UpcomingCohorts } from "./cohorts";
import { ColumnMarkdown } from "./page-sections";
import { ProgramFacts } from "./program-facts";

/**
 * "Detalles de la Certificación", as the MX program pages head them, then
 * the program's `##` sections (características, material, contenidos,
 * requisitos), a row each: the title, then its lists beside it from 1024
 * px, under it on a phone. A section no program has yet shows the same.
 */
function Details({ sections }: Readonly<{ sections: readonly Section[] }>) {
  if (sections.length === 0) {
    return null;
  }
  return (
    <section
      aria-labelledby="detalles-de-la-certificacion"
      className="bg-muted py-16 md:py-24"
    >
      <Container className="flex flex-col gap-10">
        <h2
          className="font-title-caps text-primary scroll-mt-24 text-balance"
          id="detalles-de-la-certificacion"
        >
          {m.program_details_title()}
        </h2>
        <div className="divide-y">
          {sections.map((section) => (
            <section
              className="grid gap-x-16 gap-y-4 py-10 first:pt-0 last:pb-0 lg:grid-cols-[2fr_3fr]"
              id={section.heading.id}
              key={section.heading.key}
            >
              {/* 24 px: the statement's blue is AA only as large text. */}
              <h3 className="font-ui text-statement scroll-mt-24 text-2xl font-medium text-balance">
                {section.heading.text}
              </h3>
              <ColumnMarkdown
                blocks={section.blocks}
                className="text-muted-foreground"
              />
            </section>
          ))}
        </div>
      </Container>
    </section>
  );
}

/**
 * A program page, one composition for all six, from its content and the
 * Sheet: the belt's photo hero (the route preloads it), the facts card
 * (hours, modality, modules) beside the page's opening, "Detalles de la
 * Certificación", then its next dates beside "Solicitud de información",
 * the lead form with the program already chosen (brief 04). The navy pre-footer follows, from the shell. Alt text follows the
 * text's language, `page.locale`.
 */
export function ProgramPage({
  data,
  hero,
  slug,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto; slug: LeadProgram }>) {
  const { page, programs } = data;
  const { locale } = page;
  const program = programs.find((p) => p.slug === slug);
  const cohorts = data.cohorts.filter((cohort) => cohort.program === slug);
  const { lead, sections } = splitSections(page.blocks);
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{
          alt: beltPhotoAlt(programs, slug, locale),
          phone: hero.phone,
          source: hero.wide,
        }}
        // At 28 px with the caps' 0.17em, "Master Black Belt" and "Upgrade
        // de Green" are wider than a 390 px phone's line, so those titles
        // took three lines; 0.08em fits two, on a 375 px phone too.
        title={
          <span className="tracking-[0.08em] sm:tracking-[inherit]">
            {page.title}
          </span>
        }
        tone="band"
      />
      <div className="py-16 md:py-24">
        {/* The facts lead on a phone: a long opening right under the hero
            would outgrow it on a tall screen and take its LCP. From 1024
            px they sit beside the opening, on its right. */}
        <Container className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[3fr_2fr]">
          {program ? (
            <div className="lg:col-start-2 lg:row-start-1">
              <ProgramFacts program={program} />
            </div>
          ) : null}
          <ColumnMarkdown
            blocks={lead}
            className="text-muted-foreground lg:col-start-1 lg:row-start-1"
          />
        </Container>
      </div>
      <Details sections={sections} />
      <div className="py-16 md:py-24">
        <Container className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-[2fr_3fr]">
          <section aria-labelledby="proximas-fechas">
            <h2
              className="font-title-caps text-primary scroll-mt-24 text-balance"
              id="proximas-fechas"
            >
              {m.cohorts_title()}
            </h2>
            <UpcomingCohorts cohorts={cohorts} />
          </section>
          <section
            aria-labelledby="solicitud-de-informacion"
            className="bg-muted rounded-md px-4 py-8 sm:p-8 md:p-10"
          >
            <h2
              className="font-title-caps text-primary mb-6 scroll-mt-24 text-balance"
              id="solicitud-de-informacion"
            >
              {m.program_form_title()}
            </h2>
            <LazyLeadForm program={slug} />
          </section>
        </Container>
      </div>
    </article>
  );
}
