import { ChevronRightIcon } from "lucide-react";
import conferencia from "@/assets/fotos/entrenamiento/conferencia.jpg?w=390;740&quality=40&picture";
// The two modalities share one shape: each is cropped at build to 2:1.
import enLinea from "@/assets/fotos/entrenamiento/en-linea.png?w=350&aspect=2:1&quality=40&picture";
import presencial from "@/assets/fotos/entrenamiento/presencial.jpg?w=390;745&aspect=2:1&quality=40&picture";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { Band } from "@/components/sections/band";
import { PhotoHero } from "@/components/sections/photo-hero";
import { StatRow } from "@/components/sections/stat-row";
import { buttonVariants } from "@/components/ui/button-variants";
import { contact } from "@/content/contact";
import type { LoadedPage } from "@/content/page-data";
import type { Cohort, Locale, Program, Stat } from "@/content/schema";
import type { Section } from "@/content/sections";
import {
  listStats,
  openingParagraph,
  splitSections,
  takeParagraphs,
} from "@/content/sections";
import { whatsappHref } from "@/lib/contact";
import { dayAndMonth, dayText } from "@/lib/format";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";
import { CertificationCards } from "./certification-cards";
import { LazyProgramMatrixBlock } from "./lazy-program-matrix";
import { Inlines } from "./markdown";
import {
  BelowTheFold,
  ColumnMarkdown,
  ExtraLead,
  OtherSections,
} from "./page-sections";

/** Links in white text, on navy. */
const ON_BAND = "[&_a]:text-band-foreground";

/** The brand pill inverted, white on navy (as the pre-footer's). */
const ON_BAND_PILL =
  "bg-band-foreground text-band hover:bg-band-foreground/90 focus-visible:ring-band-foreground/60 h-auto min-h-12 py-2 whitespace-normal text-balance";

/** A text link that reads as one: the ink color, underlined. */
const TEXT_LINK =
  "font-ui text-ink hover:text-ink-strong inline-flex min-h-11 items-center font-medium underline underline-offset-4";

/** Where a program page's lead form starts (program-page.tsx). */
const FORM_ID = "solicitud-de-informacion";

/**
 * The `##` sections content/{es,en}/entrenamiento.md hold, by their id in
 * content/sources.json, the same in both languages. A
 * section this list misses still shows: as figures when it is a list of
 * them, else as a plain band.
 */
const CALL = "conviertete-en-un-profesionista-de-alto-valor";
const MODES = "modalidades";
const LAID_OUT = new Set([CALL, MODES]);

/** The modalities' photos, in the order the page's list names them. */
const MODE_PHOTOS = [
  { source: enLinea, alt: m.training_online_alt },
  { source: presencial, alt: m.training_in_person_alt },
];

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
 * The modalities: the opening as a blue statement, the list's items as two
 * photos with their names (En línea, Presencial), then the rest of the
 * text. A list with sub-items stays a list, so none of them goes missing.
 */
function Modes({
  locale,
  section,
}: Readonly<{ locale: Locale; section: Section }>) {
  const { opening, rest } = openingParagraph(section.blocks);
  const at = rest.findIndex(
    (block) =>
      block.type === "list" && block.items.every((i) => i.items.length === 0)
  );
  const list = rest[at];
  const before = list ? rest.slice(0, at) : rest;
  const after = list ? rest.slice(at + 1) : [];
  return (
    <section className="py-16 md:py-24" id={section.heading.id}>
      <Container className="flex flex-col items-center gap-8 text-center">
        <h2 className="font-title-caps text-primary text-balance">
          {section.heading.text}
        </h2>
        {opening ? (
          <p className="font-statement text-statement max-w-3xl text-balance">
            <Inlines nodes={opening} />
          </p>
        ) : null}
        {before.length > 0 ? (
          <ColumnMarkdown
            blocks={before}
            className="text-muted-foreground max-w-3xl"
          />
        ) : null}
        {list?.type === "list" ? (
          // Two across even on a phone: the online photo is 350 px wide. No
          // `items-center` in the cards: it fits a photo to its own width,
          // which is 0 until its file comes, so it would hold no room.
          <ul className="grid w-full max-w-xl grid-cols-2 gap-4 sm:gap-6">
            {list.items.map((item, index) => {
              const photo = MODE_PHOTOS[index];
              return (
                <li className="flex flex-col gap-3" key={item.key}>
                  {photo ? (
                    <ResponsiveImage
                      alt={photo.alt({}, { locale })}
                      className="h-auto w-full rounded-md"
                      sizes="(min-width: 608px) 276px, calc(50vw - 24px)"
                      source={photo.source}
                    />
                  ) : null}
                  <span className="font-ui text-ink text-xl font-medium">
                    <Inlines nodes={item.children} />
                  </span>
                </li>
              );
            })}
          </ul>
        ) : null}
        {after.length > 0 ? (
          <ColumnMarkdown
            blocks={after}
            className="text-muted-foreground max-w-3xl"
          />
        ) : null}
      </Container>
    </section>
  );
}

/**
 * The trained people's figures, as the MX page counts them under its
 * modalities: content/stats.json, which has no heading on the MX page
 * either.
 */
function Figures({ stats }: Readonly<{ stats: readonly Stat[] }>) {
  return (
    <Band className="py-16 md:py-24" variant="muted">
      <div className="w-full max-w-3xl">
        <StatRow stats={stats} />
      </div>
    </Band>
  );
}

/**
 * Sections the layout does not place, after the modalities: a lone list of
 * bold figures as big numerals, anything else as a plain band.
 */
function MoreSections({
  sections,
}: Readonly<{ sections: readonly Section[] }>) {
  return sections.map((section) => {
    const stats = listStats(section.blocks);
    return stats ? (
      <Band
        className="py-16 md:py-24"
        id={section.heading.id}
        key={section.heading.key}
        title={section.heading.text}
        variant="muted"
      >
        <div className="w-full max-w-3xl">
          <StatRow stats={stats} />
        </div>
      </Band>
    ) : (
      <OtherSections key={section.heading.key} sections={[section]} />
    );
  });
}

/**
 * The next cohort, as the MX card dates it: a tile with its first day and
 * month, the program, the dates, and "Regístrate" to that program's form.
 */
function NextTraining({
  cohort,
  program,
}: Readonly<{ cohort: Cohort; program: Program | undefined }>) {
  const { day, month } = dayAndMonth(cohort.start);
  return (
    <div className="flex items-start gap-5">
      <p className="bg-band-foreground text-band flex min-w-20 flex-col items-center rounded-md px-3 py-2 text-center">
        <span className="font-ui text-4xl leading-none font-semibold">
          {day}
        </span>
        <span className="font-ui text-sm font-medium capitalize">{month}</span>
      </p>
      <div className="flex flex-col items-start gap-2">
        {program ? (
          <p className="font-ui text-2xl font-medium">{program.name}</p>
        ) : null}
        <p className="font-ui text-lg font-semibold">
          {m.cohort_dates({
            start: dayText(cohort.start),
            end: dayText(cohort.end),
          })}
        </p>
        {program ? (
          <a
            className={buttonVariants({
              variant: "brand",
              className: cn("mt-2", ON_BAND_PILL),
            })}
            href={localizeHref(`/entrenamiento/${program.slug}#${FORM_ID}`)}
          >
            {m.training_register()}
            <ChevronRightIcon aria-hidden />
          </a>
        ) : null}
      </div>
    </div>
  );
}

/** No date announced yet: the visitor asks instead. */
function AskForDates() {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <a
        className={buttonVariants({
          variant: "brand",
          className: ON_BAND_PILL,
        })}
        href={localizeHref("/contacto")}
      >
        {m.next_dates_contact()}
        <ChevronRightIcon aria-hidden />
      </a>
      {contact ? (
        <a
          className="font-ui text-band-foreground inline-flex min-h-11 items-center font-medium underline underline-offset-4"
          href={whatsappHref(contact.telephone)}
        >
          {m.next_dates_whatsapp()}
        </a>
      ) : null}
    </div>
  );
}

/**
 * "Próximos entrenamientos", the MX page's dated card: its photo beside a
 * navy panel with the next cohort (the server lists them soonest first) or,
 * with none announced, "Próximas fechas: contáctanos". The calendar lists
 * every date.
 */
function UpcomingTrainings({
  cohorts,
  locale,
  programs,
}: Readonly<{ cohorts: Cohort[]; locale: Locale; programs: Program[] }>) {
  const [next] = cohorts;
  return (
    <section
      aria-labelledby="proximos-entrenamientos"
      className="py-16 md:py-24"
    >
      <Container>
        <div className="grid overflow-hidden rounded-md shadow-xl md:grid-cols-[2fr_3fr]">
          <div className="relative min-h-56">
            <ResponsiveImage
              alt={m.training_upcoming_alt({}, { locale })}
              className="absolute inset-0 size-full object-cover"
              sizes="(min-width: 1152px) 416px, (min-width: 768px) 40vw, calc(100vw - 32px)"
              source={conferencia}
            />
          </div>
          <div className="bg-band text-band-foreground dark:border-brand-steel flex flex-col items-start gap-5 px-6 py-10 md:px-12 dark:border-t-2">
            <h2
              className="font-title-caps scroll-mt-24 text-balance"
              id="proximos-entrenamientos"
            >
              {m.training_upcoming_title()}
            </h2>
            {next ? (
              <NextTraining
                cohort={next}
                program={programs.find((p) => p.slug === next.program)}
              />
            ) : (
              <AskForDates />
            )}
            <a
              className="font-ui text-band-foreground inline-flex min-h-11 items-center font-medium underline underline-offset-4"
              href={localizeHref("/entrenamiento/calendario")}
            >
              {m.training_calendar_link()}
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}

/**
 * /entrenamiento as section D lays it out, in the MX page's words: the
 * conference room under "Consulte nuestros entrenamientos", "Conviértete en
 * un profesionista de alto valor" on navy, the two modalities as photos,
 * the trained people's figures, the program table, a card per
 * certification ("Explora las certificaciones disponibles"), then
 * "Próximos entrenamientos". Every word of content/{es,en}/entrenamiento.md
 * shows, in its order; text the layout does not know shows plainly
 * (ExtraLead, MoreSections). The programs, cohorts, table and figures are
 * the Sheet's and content/'s. Alt text follows the text's language,
 * `page.locale`.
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
        {modes ? <Modes locale={locale} section={modes} /> : null}
        {stats.length > 0 ? <Figures stats={stats} /> : null}
        <MoreSections
          sections={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
        />
        {matrix ? (
          <div className="py-16 md:py-24">
            <Container>
              <LazyProgramMatrixBlock locale={locale} matrix={matrix}>
                <a
                  className={TEXT_LINK}
                  href={localizeHref("/entrenamiento/que-programa-elegir")}
                >
                  {m.training_choose_link()}
                </a>
              </LazyProgramMatrixBlock>
            </Container>
          </div>
        ) : null}
      </BelowTheFold>
      <BelowTheFold height={2000}>
        <CertificationCards locale={locale} programs={programs} />
        <UpcomingTrainings
          cohorts={cohorts}
          locale={locale}
          programs={programs}
        />
      </BelowTheFold>
    </article>
  );
}
