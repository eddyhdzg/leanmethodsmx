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

/** A section as two columns: its opening paragraph is the statement. */
export function StatementSection({ section }: Readonly<{ section: Section }>) {
  const { opening, rest } = openingParagraph(section.blocks);
  return (
    <SplitStatement
      id={section.heading.id}
      statement={opening ? <Inlines nodes={opening} /> : null}
      title={section.heading.text}
    >
      <ColumnMarkdown blocks={rest} />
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
