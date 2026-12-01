import { createIsomorphicFn } from "@tanstack/react-start";
import { ChevronRightIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import solucion from "@/assets/fotos/quienes-somos/banda-solucion.jpg?w=768;1280;1920&quality=40&picture";
import director from "@/assets/fotos/quienes-somos/director.jpg?picture";
import mapa from "@/assets/fotos/quienes-somos/mapa.png?w=640;1024&picture";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { Band } from "@/components/sections/band";
import { FlowSteps } from "@/components/sections/flow-steps";
import { ImageText } from "@/components/sections/image-text";
import { PhotoHero } from "@/components/sections/photo-hero";
import { StatRow } from "@/components/sections/stat-row";
import type { LoadedPage } from "@/content/page-data";
import type { Locale } from "@/content/schema";
import type { Section } from "@/content/sections";
import { listStats, splitSections, takeParagraphs } from "@/content/sections";
import { keepPrerendered } from "@/lib/chunk-reload";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { ClientLogoBand } from "./client-logos";
import { Inlines } from "./markdown";
import {
  BelowTheFold,
  ColumnMarkdown,
  ExtraLead,
  OtherSections,
  StatementSection,
} from "./page-sections";
import { Testimonials as TestimonialsNow } from "./testimonials";

// In the browser its code, and the format and message chunks it pulls, loads
// only when the Sheet has approved rows: none today. The server renders it at
// once: a `lazy` block suspends during the prerender, and the HTML then
// carries it after the footer, hidden until an inline script moves it
// (e2e/page-layouts.spec.ts fails on that). Start's compiler keeps one branch
// per build and drops the other's imports.
const testimonialsBlock = createIsomorphicFn()
  .server(() => TestimonialsNow)
  .client(() =>
    lazy(() =>
      import("./testimonials").then(
        (module) => ({ default: module.Testimonials }),
        keepPrerendered
      )
    )
  );
const Testimonials = testimonialsBlock();

/**
 * Links in the band's own text color, in both themes: on dark that is
 * #e6eef4 on a navy band (a card there) and white on the photo, where
 * #e6eef4 would read about 4.3:1 at the lead's lightest spot.
 */
const ON_BAND = "[&_a]:text-inherit";

/**
 * The `##` sections content/{es,en}/quienes-somos.md hold, by their id in
 * content/sources.json, the same in both languages. A
 * section this list misses still shows, as a plain band (OtherSections).
 */
const ROOTS = "nuestras-raices";
const TRACK = "nuestra-trayectoria";
const SOLUTION = "la-solucion-esta-dentro-de-su-empresa";
const PRINCIPLES = "nuestros-principios-basicos";
const PRESENCE = "presencia-global-con-un-impacto-local";
const MESSAGE = "mensaje-del-director";
const LAID_OUT = new Set([
  ROOTS,
  TRACK,
  SOLUTION,
  PRINCIPLES,
  PRESENCE,
  MESSAGE,
]);

/**
 * "Tu gente › Nuestro equipo › Reto resuelto", the solution's `###` parts,
 * right above the beach band that names them, as both sites set the cards
 * over it.
 */
function Steps({ section }: Readonly<{ section?: Section }>) {
  const parts = section ? splitSections(section.blocks, 3).sections : [];
  if (parts.length === 0) {
    return null;
  }
  return (
    <Container className="py-16 md:py-24">
      <FlowSteps
        steps={parts.map((part) => ({
          body: <ColumnMarkdown blocks={part.blocks} className="text-base" />,
          id: part.heading.id,
          title: part.heading.text,
        }))}
      />
    </Container>
  );
}

/** The figures (1,500+ participantes, 300+ empresas) as big numerals. */
function Track({ section }: Readonly<{ section?: Section }>) {
  if (!section) {
    return null;
  }
  const stats = listStats(section.blocks);
  if (!stats) {
    return <OtherSections sections={[section]} />;
  }
  return (
    <Band
      className="py-16 md:py-24"
      id={section.heading.id}
      title={section.heading.text}
      variant="muted"
    >
      <div className="w-full max-w-3xl">
        <StatRow stats={stats} />
      </div>
    </Band>
  );
}

/** "La solución está dentro de su empresa" on the beach photo. */
function Solution({ section }: Readonly<{ section?: Section }>) {
  if (!section) {
    return null;
  }
  return (
    <Band
      id={section.heading.id}
      image={solucion}
      title={section.heading.text}
      variant="photo"
    >
      <ColumnMarkdown
        blocks={splitSections(section.blocks, 3).lead}
        className={cn("max-w-3xl text-xl text-balance", ON_BAND)}
      />
    </Band>
  );
}

/**
 * The principles: the title and text on navy, then the three of them
 * (Colaboración, Metódica, Enfocada en resultados) on the muted tint, each
 * an italic title behind a steel chevron.
 */
function Principles({ section }: Readonly<{ section?: Section }>) {
  if (!section) {
    return null;
  }
  const { lead, sections: parts } = splitSections(section.blocks, 3);
  return (
    <>
      <Band id={section.heading.id} variant="navy">
        <div className="grid w-full items-center gap-x-16 gap-y-6 text-left md:grid-cols-2">
          <h2 className="font-title-caps text-balance hyphens-manual">
            {section.heading.text}
          </h2>
          <ColumnMarkdown blocks={lead} className={ON_BAND} />
        </div>
      </Band>
      {parts.length > 0 ? (
        <Band variant="muted">
          <ul className="grid w-full gap-x-10 gap-y-12 text-left md:grid-cols-3">
            {parts.map((part) => (
              <li key={part.heading.key}>
                <h3
                  className="font-display text-ink flex items-center gap-2 text-2xl italic"
                  id={part.heading.id}
                >
                  <ChevronRightIcon
                    aria-hidden
                    className="text-brand-steel size-6 shrink-0"
                  />
                  {part.heading.text}
                </h3>
                <ColumnMarkdown
                  blocks={part.blocks}
                  className="text-muted-foreground mt-3 text-base"
                />
              </li>
            ))}
          </ul>
        </Band>
      ) : null}
    </>
  );
}

/** The world map beside "Presencia global con un impacto local". */
function Presence({
  locale,
  section,
}: Readonly<{ locale: Locale; section?: Section }>) {
  if (!section) {
    return null;
  }
  return (
    <ImageText
      id={section.heading.id}
      image={{ alt: m.about_map_alt({}, { locale }), source: mapa }}
      title={section.heading.text}
    >
      <ColumnMarkdown blocks={section.blocks} />
    </ImageText>
  );
}

/**
 * The director's letter beside the portrait, which is 150 px wide: it
 * shows at that size, never stretched.
 */
function DirectorMessage({
  locale,
  section,
}: Readonly<{ locale: Locale; section?: Section }>) {
  if (!section) {
    return null;
  }
  return (
    <section className="bg-muted py-16 md:py-24" id={section.heading.id}>
      <Container className="grid gap-x-12 gap-y-8 md:grid-cols-[auto_1fr]">
        <div className="flex max-w-3xl flex-col gap-6">
          <h2 className="font-title-caps text-primary text-balance">
            {section.heading.text}
          </h2>
          <ColumnMarkdown
            blocks={section.blocks}
            className="text-muted-foreground"
          />
        </div>
        <div className="order-first">
          <ResponsiveImage
            alt={m.about_director_alt({}, { locale })}
            className="rounded-md"
            sizes="150px"
            source={director}
          />
        </div>
      </Container>
    </section>
  );
}

/**
 * /quienes-somos as both sites lay it out: the climber, the roots in two
 * columns, the figures, the three steps over the beach band, the
 * principles on navy, the map, the director's letter, then the clients.
 * Every word comes from content/{es,en}/quienes-somos.md, in its order; text
 * the layout does not know shows plainly (ExtraLead, OtherSections). The
 * photos' alt text follows the text's language, `page.locale`.
 */
export function QuienesSomosPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { page, testimonials } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const {
    rest,
    taken: [subtitle],
  } = takeParagraphs(lead, 1);
  const find = (id: string) => sections.find((s) => s.heading.id === id);
  const roots = find(ROOTS);
  return (
    <>
      <article lang={HTML_LANG[locale]}>
        <PhotoHero
          image={{
            alt: m.about_hero_alt({}, { locale }),
            phone: hero.phone,
            source: hero.wide,
          }}
          // MX's hero link, to the section under it.
          next={{
            href: `#${ROOTS}`,
            label: m.about_hero_link({}, { locale }),
          }}
          subtitle={
            subtitle ? (
              // The climber stands right of center: two lines keep the
              // subtitle on the sky, where navy text holds its contrast.
              <span className="block max-w-2xl">
                <Inlines nodes={subtitle} />
              </span>
            ) : null
          }
          title={page.title}
        />
        <ExtraLead blocks={rest} />
        {roots ? <StatementSection section={roots} /> : null}
        <BelowTheFold height={5000}>
          <Track section={find(TRACK)} />
          <Steps section={find(SOLUTION)} />
          <Solution section={find(SOLUTION)} />
          <Principles section={find(PRINCIPLES)} />
          <Presence locale={locale} section={find(PRESENCE)} />
          <DirectorMessage locale={locale} section={find(MESSAGE)} />
          <OtherSections
            sections={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
          />
          {testimonials.length > 0 ? (
            <Container>
              <Suspense fallback={null}>
                <Testimonials items={testimonials} />
              </Suspense>
            </Container>
          ) : null}
        </BelowTheFold>
      </article>
      {/* Not the page's text: the clients' band speaks the site's language. */}
      <ClientLogoBand />
    </>
  );
}
