import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";
import { Band } from "@/components/sections/band";
import { SplitStatement } from "@/components/sections/split-statement";
import type { Block } from "@/content/markdown";
import type { Section } from "@/content/sections";
import { openingParagraph } from "@/content/sections";
import { cn } from "@/lib/utils";
import { Inlines, Markdown } from "./markdown";

/**
 * Markdown in a column: no margin above its first block or below its last,
 * so it lines up with the column beside it.
 */
export function ColumnMarkdown({
  blocks,
  className,
}: Readonly<{ blocks: Block[]; className?: string }>) {
  return (
    <Markdown
      blocks={blocks}
      className={cn("[&>:first-child]:mt-0 [&>:last-child]:mb-0", className)}
    />
  );
}

/**
 * What a page's lead holds beyond the hero's lines (a paragraph or a list
 * added in its Google Doc), under the hero: no text goes missing.
 */
export function ExtraLead({ blocks }: Readonly<{ blocks: Block[] }>) {
  if (blocks.length === 0) {
    return null;
  }
  return (
    <Container className="pt-12 md:pt-16">
      <ColumnMarkdown
        blocks={blocks}
        className="text-muted-foreground max-w-3xl"
      />
    </Container>
  );
}

/**
 * Part of a page below its first screen, left out of the first layout
 * (`content-visibility: auto`) until the visitor nears it: its lazy photos
 * then load after the hero paints, not beside it. The text stays in the DOM
 * and the accessibility tree, and anchors and find in page still reach it.
 * `height`, a rough guess in px, holds the scrollbar until it renders.
 */
export function BelowTheFold({
  children,
  height,
}: Readonly<{ children: ReactNode; height: number }>) {
  return (
    <div
      className="[content-visibility:auto]"
      style={{ containIntrinsicSize: `auto ${height}px` }}
    >
      {children}
    </div>
  );
}

/**
 * A section as two columns: its opening paragraph is the statement. An
 * icon goes above its title, and `children` (a diagram) after its text.
 */
export function StatementSection({
  children,
  icon,
  section,
}: Readonly<{ children?: ReactNode; icon?: ReactNode; section: Section }>) {
  const { opening, rest } = openingParagraph(section.blocks);
  return (
    <SplitStatement
      icon={icon}
      id={section.heading.id}
      statement={opening ? <Inlines nodes={opening} /> : null}
      title={section.heading.text}
    >
      <ColumnMarkdown blocks={rest} />
      {children}
    </SplitStatement>
  );
}

/**
 * The sections a page's layout does not place (a heading added in its
 * Google Doc), each as a plain band after the others: no text goes missing.
 */
export function OtherSections({
  sections,
}: Readonly<{ sections: readonly Section[] }>) {
  return (
    <>
      {sections.map((section) => (
        <Band
          id={section.heading.id}
          key={section.heading.key}
          title={section.heading.text}
        >
          <Markdown
            blocks={section.blocks}
            className="text-muted-foreground w-full max-w-3xl text-left"
          />
        </Band>
      ))}
    </>
  );
}
