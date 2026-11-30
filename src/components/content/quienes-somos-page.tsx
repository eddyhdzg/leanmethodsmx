import { ChevronRightIcon } from "lucide-react";
import solucion from "@/assets/fotos/quienes-somos/banda-solucion.jpg?w=640;1280;1920&picture";
import director from "@/assets/fotos/quienes-somos/director.jpg?picture";
import hero from "@/assets/fotos/quienes-somos/hero-quienes-somos.jpg?w=640;1280;1920&picture";
import mapa from "@/assets/fotos/quienes-somos/mapa.png?w=640;1024&picture";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { Band } from "@/components/sections/band";
import { FlowSteps } from "@/components/sections/flow-steps";
import { ImageText } from "@/components/sections/image-text";
import { PhotoHero } from "@/components/sections/photo-hero";
import { StatRow } from "@/components/sections/stat-row";
import type { LoadedPage } from "@/content/page-data";
import type { Section } from "@/content/sections";
import {
  blocksText,
  listStats,
  paragraphs,
  splitSections,
} from "@/content/sections";
import { HTML_LANG } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { ClientLogoBand } from "./client-logos";
import { Inlines, Markdown } from "./markdown";
import { COLUMN_TEXT, OtherSections, StatementSection } from "./page-sections";
import { Testimonials } from "./testimonials";

/** Links in white text, on navy or on a photo's veil. */
const ON_BAND = "[&_a]:text-band-foreground";

/**
 * The `##` sections content/es/quienes-somos.md holds, by heading id. A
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
 * right under the roots as on both sites; the solution's own text is the
 * photo band below.
 */
function Steps({ section }: Readonly<{ section?: Section }>) {
  const parts = section ? splitSections(section.blocks, 3).sections : [];
  if (parts.length === 0) {
    return null;
  }
  return (
    <Container className="pb-16 md:pb-24">
      <FlowSteps
        steps={parts.map((part) => ({
          title: part.heading.text,
          body: blocksText(part.blocks),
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
      <Markdown
        blocks={splitSections(section.blocks, 3).lead}
        className={cn("max-w-3xl text-xl text-balance", COLUMN_TEXT, ON_BAND)}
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
          <Markdown blocks={lead} className={cn(COLUMN_TEXT, ON_BAND)} />
        </div>
      </Band>
      {parts.length > 0 ? (
        <Band variant="muted">
          <ul className="grid w-full gap-x-10 gap-y-12 text-left md:grid-cols-3">
            {parts.map((part) => (
              <li key={part.heading.key}>
                <h3 className="font-display text-ink flex items-center gap-2 text-2xl italic">
                  <ChevronRightIcon
                    aria-hidden
                    className="text-brand-steel size-6 shrink-0"
                  />
                  {part.heading.text}
                </h3>
                <Markdown
                  blocks={part.blocks}
                  className={cn(
                    "text-muted-foreground mt-3 text-base",
                    COLUMN_TEXT
                  )}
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
function Presence({ section }: Readonly<{ section?: Section }>) {
  if (!section) {
    return null;
  }
  return (
    <ImageText
      id={section.heading.id}
      image={{ alt: m.about_map_alt(), source: mapa }}
      title={section.heading.text}
    >
      <Markdown blocks={section.blocks} className={COLUMN_TEXT} />
    </ImageText>
  );
}

/**
 * The director's letter beside the portrait, which is 150 px wide: it
 * shows at that size, never stretched.
 */
function DirectorMessage({ section }: Readonly<{ section?: Section }>) {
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
          <Markdown
            blocks={section.blocks}
            className={cn("text-muted-foreground", COLUMN_TEXT)}
          />
        </div>
        <div className="order-first">
          <ResponsiveImage
            alt={m.about_director_alt()}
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
 * columns, the three steps, the figures, the beach band, the principles on
 * navy, the map, the director's letter, the clients. Every word comes from
 * content/es/quienes-somos.md; a section the layout does not know shows as
 * a plain band before the testimonials.
 */
export function QuienesSomosPage({ data }: Readonly<{ data: LoadedPage }>) {
  const { page, testimonials } = data;
  const { lead, sections } = splitSections(page.blocks);
  const [subtitle] = paragraphs(lead);
  const find = (id: string) => sections.find((s) => s.heading.id === id);
  const roots = find(ROOTS);
  return (
    <article lang={HTML_LANG[page.locale]}>
      <PhotoHero
        image={{ alt: m.about_hero_alt(), source: hero }}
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
      {roots ? <StatementSection section={roots} /> : null}
      <Steps section={find(SOLUTION)} />
      <Track section={find(TRACK)} />
      <Solution section={find(SOLUTION)} />
      <Principles section={find(PRINCIPLES)} />
      <Presence section={find(PRESENCE)} />
      <DirectorMessage section={find(MESSAGE)} />
      <OtherSections
        sections={sections.filter((s) => !LAID_OUT.has(s.heading.id))}
      />
      <Container>
        <Testimonials items={testimonials} />
      </Container>
      <ClientLogoBand />
    </article>
  );
}
