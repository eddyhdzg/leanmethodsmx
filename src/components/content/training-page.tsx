import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
import bannerFechas from "@/assets/fotos/entrenamiento/banner-fechas.jpg?w=390;768&quality=40&picture";
// The two modalities share one shape: each is cropped at build to 2:1.
import enLinea from "@/assets/fotos/entrenamiento/en-linea.png?w=350&aspect=2:1&quality=40&picture";
// The certification cards ask for the same files as a program page's phone
// hero (src/routes/entrenamiento/*.tsx), so one visit caches the other's.
import blackBelt from "@/assets/fotos/entrenamiento/fechas-black-belt.jpg?w=390;768&quality=35&picture";
import champion from "@/assets/fotos/entrenamiento/fechas-champion.jpg?w=390;768&quality=35&picture";
import greenBelt from "@/assets/fotos/entrenamiento/fechas-green-belt.jpg?w=390;768&quality=35&picture";
import masterBlackBelt from "@/assets/fotos/entrenamiento/fechas-master-black-belt.jpg?w=390;768&quality=35&picture";
import yellowBelt from "@/assets/fotos/entrenamiento/fechas-yellow-belt.jpg?w=390;768&quality=35&picture";
import presencial from "@/assets/fotos/entrenamiento/presencial.jpg?w=390;745&aspect=2:1&quality=40&picture";
import programas from "@/assets/fotos/entrenamiento/programas.jpg?w=640;796&picture";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { Band } from "@/components/sections/band";
import { PhotoHero } from "@/components/sections/photo-hero";
import { StatRow } from "@/components/sections/stat-row";
import { buttonVariants } from "@/components/ui/button-variants";
import { contact } from "@/content/contact";
import type { LoadedPage } from "@/content/page-data";
import type { Cohort, Locale, Program } from "@/content/schema";
import type { Section } from "@/content/sections";
import {
  listStats,
  openingParagraph,
  splitSections,
  takeParagraphs,
} from "@/content/sections";
import { whatsappHref } from "@/lib/contact";
import { dayText, modalityText } from "@/lib/format";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";
import { beltPhotoAlt, photoSlug } from "./belt-photo";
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

/**
 * The `##` sections content/es/entrenamiento.md holds, by heading id. A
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

/** The certification cards' photos, by the belt printed on each. */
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
          // Two across even on a phone: the online photo is 350 px wide.
          <ul className="grid w-full max-w-xl grid-cols-2 gap-4 sm:gap-6">
            {list.items.map((item, index) => {
              const photo = MODE_PHOTOS[index];
              return (
                <li className="flex flex-col items-center gap-3" key={item.key}>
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
 * Sections the layout does not place, after the modalities: a lone list of
 * bold figures (the MX page's 10,521 Ejecutivos y Champions...) as big
 * numerals, anything else as a plain band.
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
 * The belt matrix, a table drawn as an image: its alt text reads the table
 * out. It sits on white paper in both themes, as it was drawn.
 */
function ProgramsMatrix({ locale }: Readonly<{ locale: Locale }>) {
  return (
    <div className="py-16 md:py-24">
      <Container className="flex justify-center">
        <figure className="bg-logo-tile w-full max-w-xl rounded-md p-2">
          <ResponsiveImage
            alt={m.training_programs_alt({}, { locale })}
            className="h-auto w-full"
            sizes="(min-width: 608px) 560px, calc(100vw - 48px)"
            source={programas}
          />
        </figure>
      </Container>
    </div>
  );
}

/**
 * A certification: its belt's photo, name, hours and modality, and the
 * brand pill to its page.
 */
function CertificationCard({
  locale,
  program,
  programs,
}: Readonly<{ locale: Locale; program: Program; programs: Program[] }>) {
  const photo = BELT_PHOTOS[photoSlug(program.slug)];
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
      <div className="flex flex-1 flex-col items-center gap-2 px-6 pt-6 pb-8 text-center">
        <h3 className="font-ui text-statement text-2xl font-medium text-balance">
          {program.name}
        </h3>
        <p className="text-muted-foreground">
          {[
            m.program_hours({ hours: program.hours }),
            modalityText(program.modalities),
          ].join(" · ")}
        </p>
        <a
          // It navigates, so it stays an <a>, styled as the brand pill. A
          // long name wraps inside the pill rather than overflow a phone.
          className={buttonVariants({
            variant: "brand",
            className:
              "mt-auto h-auto min-h-12 py-2 whitespace-normal text-balance",
          })}
          href={localizeHref(`/entrenamiento/${program.slug}`)}
        >
          {m.program_link({ name: program.name })}
          <ChevronRightIcon aria-hidden />
        </a>
      </div>
    </article>
  );
}

function CertificationCards({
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

/** The next cohort's program, dates and details, and the pill to its page. */
function CohortDetails({
  cohort,
  program,
}: Readonly<{ cohort: Cohort; program: Program | undefined }>) {
  return (
    <>
      {program ? (
        <p className="font-ui text-2xl font-medium">{program.name}</p>
      ) : null}
      <p className="font-ui text-lg font-semibold">
        {m.cohort_dates({
          start: dayText(cohort.start),
          end: dayText(cohort.end),
        })}
      </p>
      <p>
        {[
          modalityText([cohort.modality]),
          cohort.city,
          cohort.format,
          cohort.hours ? m.program_hours({ hours: cohort.hours }) : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {program ? (
        <a
          className={buttonVariants({
            variant: "brand",
            className: cn("mt-4", ON_BAND_PILL),
          })}
          href={localizeHref(`/entrenamiento/${program.slug}`)}
        >
          {m.program_link({ name: program.name })}
          <ChevronRightIcon aria-hidden />
        </a>
      ) : null}
    </>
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
 * The next cohort (the server lists them soonest first), as the MX page's
 * dated card: a photo beside a navy panel. With none announced, the panel
 * asks the visitor to get in touch: "Próximas fechas: contáctanos".
 */
function NextCohort({
  cohorts,
  locale,
  programs,
}: Readonly<{ cohorts: Cohort[]; locale: Locale; programs: Program[] }>) {
  const [next] = cohorts;
  return (
    <section aria-labelledby="proximas-fechas" className="py-16 md:py-24">
      <Container>
        <div className="grid overflow-hidden rounded-md shadow-xl md:grid-cols-[2fr_3fr]">
          <div className="relative min-h-56">
            <ResponsiveImage
              alt={m.training_cohort_alt({}, { locale })}
              className="absolute inset-0 size-full object-cover"
              sizes="(min-width: 1152px) 416px, (min-width: 768px) 40vw, calc(100vw - 32px)"
              source={bannerFechas}
            />
          </div>
          <div className="bg-band text-band-foreground dark:border-brand-steel flex flex-col items-start gap-3 px-6 py-10 md:px-12 dark:border-t-2">
            <h2
              className="font-title-caps scroll-mt-24 text-balance"
              id="proximas-fechas"
            >
              {m.cohorts_title()}
            </h2>
            {next ? (
              <CohortDetails
                cohort={next}
                program={programs.find((p) => p.slug === next.program)}
              />
            ) : (
              <AskForDates />
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

/**
 * /entrenamiento as section D lays it out: the conference room, "Conviértete
 * en un profesionista de alto valor" on navy, the two modalities as photos,
 * the belt matrix, a card per certification, then the next cohort. Every
 * word of content/es/entrenamiento.md shows, in its order; text the layout
 * does not know shows plainly (ExtraLead, MoreSections). The programs and
 * cohorts are the Sheet's. Alt text follows the text's language,
 * `page.locale`: Spanish while /en shows the Spanish page.
 */
export function TrainingPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { cohorts, page, programs } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const {
    rest,
    taken: [subtitle, tagline],
  } = takeParagraphs(lead, 2);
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
        subtitle={subtitle ? <Inlines nodes={subtitle} /> : null}
        tagline={tagline ? <Inlines nodes={tagline} /> : null}
        title={page.title}
        tone="overlay"
      />
      <ExtraLead blocks={rest} />
      {call ? <Call section={call} /> : null}
      <BelowTheFold height={1600}>
        {modes ? <Modes locale={locale} section={modes} /> : null}
        <MoreSections
          sections={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
        />
        <ProgramsMatrix locale={locale} />
      </BelowTheFold>
      <BelowTheFold height={2000}>
        <CertificationCards locale={locale} programs={programs} />
        <NextCohort cohorts={cohorts} locale={locale} programs={programs} />
      </BelowTheFold>
    </article>
  );
}
