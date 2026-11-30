import { Container } from "@/components/layout/container";
import { PhotoHero } from "@/components/sections/photo-hero";
import { buttonVariants } from "@/components/ui/button-variants";
import type { Block, Inline } from "@/content/markdown";
import { plainText } from "@/content/markdown";
import type { LoadedPage } from "@/content/page-data";
import type { Locale, ProgramMatrix } from "@/content/schema";
import type { Section } from "@/content/sections";
import { splitSections } from "@/content/sections";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { jumpWithoutHash } from "@/lib/jump";
import { m } from "@/paraglide/messages.js";
import { LazyProgramSections, LazyProgramsTail } from "./lazy-training-blocks";
import { ColumnMarkdown, ExtraLead } from "./page-sections";

/** "Programas", the section that holds the jump row (content/es). */
const PROGRAMS = "programas";

type Link = Extract<Inline, { type: "link" }>;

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
 * anchors), then the program table and the MX diagram of the levels, whose
 * code loads after the page's own (ProgramsTail).
 */
function ProgramsSection({
  locale,
  matrix,
  section,
}: Readonly<{ locale: Locale; matrix: ProgramMatrix; section: Section }>) {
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
        <LazyProgramsTail locale={locale} matrix={matrix} />
      </Container>
    </section>
  );
}

/**
 * ¿Qué programa elegir?, in the MX page's words: the training photo, then
 * "Programas" (the jump row, the program table and the MX diagram), each
 * program's section with its MX link, and the certification cards. Every
 * word of content/es/que-programa-elegir.md shows, in its order. Alt text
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
      <LazyProgramSections
        locale={locale}
        programs={programs}
        sections={others}
      />
    </article>
  );
}
