import { ChevronRightIcon } from "lucide-react";
import diagram from "@/assets/fotos/que-programa-elegir/certificacion-lean-seis-sigma.jpg?w=480;720;960&quality=80&picture";
import diagramFull from "@/assets/fotos/que-programa-elegir/certificacion-lean-seis-sigma.jpg?w=960&lightbox";
import { Container } from "@/components/layout/container";
import { PhotoHero } from "@/components/sections/photo-hero";
import { buttonVariants } from "@/components/ui/button-variants";
import type { Block, Inline } from "@/content/markdown";
import { plainText } from "@/content/markdown";
import type { LoadedPage } from "@/content/page-data";
import type { Locale, Program, ProgramMatrix } from "@/content/schema";
import type { Section } from "@/content/sections";
import { splitSections } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { jumpWithoutHash } from "@/lib/jump";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";
import { CertificationCards } from "./certification-cards";
import { LazyProgramMatrixBlock } from "./lazy-program-matrix";
import { ColumnMarkdown, ExtraLead } from "./page-sections";
import { ZoomableImage } from "./zoomable-image";

/** "Programas", the section that holds the jump row: its id in both
 * languages (content/sources.json). */
const PROGRAMS = "programas";

type Link = Extract<Inline, { type: "link" }>;

/** A paragraph that is one link and nothing else, or null. */
function onlyLink(block: Block | undefined): Link | null {
  if (block?.type !== "paragraph") {
    return null;
  }
  const words = block.children.filter(
    (node) => !(node.type === "text" && node.value.trim() === "")
  );
  const [link] = words;
  return words.length === 1 && link?.type === "link" ? link : null;
}

/** A paragraph's links when it holds nothing else (the jump row), or null. */
function linkRow(block: Block): Link[] | null {
  if (block.type !== "paragraph") {
    return null;
  }
  const words = block.children.filter(
    (node) => !(node.type === "text" && node.value.trim() === "")
  );
  const links = words.filter((node): node is Link => node.type === "link");
  return links.length > 0 && links.length === words.length ? links : null;
}

/**
 * "Programas": the jump row to each program's section (the MX page's
 * anchors), the program table with the drawing it was read from, and the
 * MX diagram of the levels, which a tap opens full size.
 */
function ProgramsSection({
  locale,
  matrix,
  section,
}: Readonly<{
  locale: Locale;
  matrix: ProgramMatrix | null;
  section: Section;
}>) {
  // Any other text of the section stays text, under the row.
  const jumps = section.blocks.flatMap((block) => linkRow(block) ?? []);
  const rest = section.blocks.filter((block) => linkRow(block) === null);
  return (
    <section className="py-16 md:py-24" id={section.heading.id}>
      <Container className="flex flex-col items-center gap-10 text-center">
        <h2 className="font-title-caps text-primary scroll-mt-24 text-balance">
          {section.heading.text}
        </h2>
        {jumps.length > 0 ? (
          <nav aria-label={section.heading.text}>
            <ul className="flex flex-wrap justify-center gap-3">
              {jumps.map((link) => (
                <li key={link.key}>
                  <a
                    className={buttonVariants({ variant: "outline-brand" })}
                    href={link.href}
                    // The router would refetch the page on a hash change.
                    onClick={jumpWithoutHash}
                  >
                    {plainText(link.children)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {rest.length > 0 ? (
          <ColumnMarkdown
            blocks={rest}
            className="text-muted-foreground max-w-3xl text-left"
          />
        ) : null}
        {matrix ? (
          <LazyProgramMatrixBlock locale={locale} matrix={matrix} />
        ) : null}
        <figure className="w-full max-w-2xl">
          <ZoomableImage
            alt={m.choose_program_diagram_alt({}, { locale })}
            full={diagramFull}
            sizes="(min-width: 704px) 640px, calc(100vw - 32px)"
            source={diagram}
          />
        </figure>
      </Container>
    </section>
  );
}

/**
 * A program's section: its name in light caps beside the MX text, then the
 * pill to its page. The pills all read "Características, Material y
 * Temario", as on the MX page, so each one's name adds the program.
 */
function ProgramSection({
  muted,
  programs,
  section,
}: Readonly<{ muted: boolean; programs: Program[]; section: Section }>) {
  const link = onlyLink(section.blocks.at(-1));
  const body = link ? section.blocks.slice(0, -1) : section.blocks;
  const program = programs.find(
    (p) => link?.href === `/entrenamiento/${p.slug}`
  );
  const text = link ? plainText(link.children) : "";
  return (
    <section
      // A jump lands here and takes focus (src/lib/jump.ts): no ring.
      className={cn("py-16 outline-hidden md:py-24", muted && "bg-muted")}
      id={section.heading.id}
    >
      <Container className="grid gap-x-16 gap-y-6 lg:grid-cols-[2fr_3fr]">
        <h2 className="font-title-caps text-primary scroll-mt-24 text-balance hyphens-manual">
          {section.heading.text}
        </h2>
        <div className="flex flex-col items-start gap-6">
          <ColumnMarkdown blocks={body} className="text-muted-foreground" />
          {link ? (
            <a
              aria-label={
                program
                  ? m.program_page_link_label({ text, name: program.name })
                  : undefined
              }
              className={buttonVariants({
                variant: "brand",
                className:
                  "h-auto min-h-12 py-2 whitespace-normal text-balance",
              })}
              href={localizeHref(link.href)}
            >
              {text}
              <ChevronRightIcon aria-hidden />
            </a>
          ) : null}
        </div>
      </Container>
    </section>
  );
}

/**
 * ¿Qué programa elegir?, in the MX page's words: the training photo, then
 * "Programas" (the jump row, the program table and the MX diagram), each
 * program's section with its MX link, and the certification cards. Every
 * word of content/{es,en}/que-programa-elegir.md shows, in its order. Alt text
 * follows the text's language, `page.locale`.
 */
export function ChooseProgramPage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { matrix, page, programs } = data;
  const { locale } = page;
  const { lead, sections } = splitSections(page.blocks);
  const programsSection = sections.find((s) => s.heading.id === PROGRAMS);
  const others = sections.filter((s) => s.heading.id !== PROGRAMS);
  return (
    <article lang={HTML_LANG[locale]}>
      <PhotoHero
        image={{
          alt: m.training_hero_alt({}, { locale }),
          phone: hero.phone,
          source: hero.wide,
        }}
        // No hyphens: balanced on a phone, "PROGRAMA" broke in two though
        // every word of the title fits a 320 px line whole.
        title={<span className="hyphens-manual">{page.title}</span>}
        tone="overlay"
      />
      <ExtraLead blocks={lead} />
      {programsSection ? (
        <ProgramsSection
          locale={locale}
          matrix={matrix}
          section={programsSection}
        />
      ) : null}
      {others.map((section, index) => (
        <ProgramSection
          key={section.heading.key}
          muted={index % 2 === 0}
          programs={programs}
          section={section}
        />
      ))}
      <CertificationCards locale={locale} programs={programs} />
    </article>
  );
}
