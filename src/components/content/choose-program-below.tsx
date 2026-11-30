import { ChevronRightIcon } from "lucide-react";
import diagram from "@/assets/fotos/que-programa-elegir/certificacion-lean-seis-sigma.jpg?w=640;960&quality=80&picture";
import diagramFull from "@/assets/fotos/que-programa-elegir/certificacion-lean-seis-sigma.jpg?w=960&lightbox";
import { Container } from "@/components/layout/container";
import { buttonVariants } from "@/components/ui/button-variants";
import type { Block, Inline } from "@/content/markdown";
import { plainText } from "@/content/markdown";
import type { Locale, Program, ProgramMatrix } from "@/content/schema";
import type { Section } from "@/content/sections";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";
import { CertificationCards } from "./certification-cards";
import { ColumnMarkdown } from "./page-sections";
import { ProgramMatrixBlock } from "./program-matrix";
import { ZoomableImage } from "./zoomable-image";

// ¿Qué programa elegir? below its first screen (choose-program-page.tsx has
// the rest): its code loads after the page's own (lazy-training-blocks.tsx).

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

export type ProgramsTailProps = Readonly<{
  locale: Locale;
  matrix: ProgramMatrix;
}>;

/**
 * Under "Programas"' jump row: the program table with the drawing it was
 * read from, and the MX diagram of the levels, which a tap opens full size.
 */
export function ProgramsTail({ locale, matrix }: ProgramsTailProps) {
  return (
    <>
      <ProgramMatrixBlock locale={locale} matrix={matrix} />
      <figure className="w-full max-w-2xl">
        <ZoomableImage
          alt={m.choose_program_diagram_alt({}, { locale })}
          full={diagramFull}
          sizes="(min-width: 704px) 640px, calc(100vw - 32px)"
          source={diagram}
        />
      </figure>
    </>
  );
}

export type ProgramSectionsProps = Readonly<{
  locale: Locale;
  programs: Program[];
  sections: readonly Section[];
}>;

/** Each program's section, muted every other one, then the cards. */
export function ProgramSections({
  locale,
  programs,
  sections,
}: ProgramSectionsProps) {
  return (
    <>
      {sections.map((section, index) => (
        <ProgramSection
          key={section.heading.key}
          muted={index % 2 === 0}
          programs={programs}
          section={section}
        />
      ))}
      <CertificationCards locale={locale} programs={programs} />
    </>
  );
}
