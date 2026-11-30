import type { Block, Inline } from "./markdown.ts";
import { plainText } from "./markdown.ts";

/**
 * A page's Markdown cut into the pieces a page layout places: each `##`
 * section, and inside one, each `###` part. Pure data, so the client can
 * run it on the blocks the loader returns.
 */

type Heading = Extract<Block, { type: "heading" }>;

/** A heading and the blocks under it, up to the next heading of its depth. */
export interface Section {
  blocks: Block[];
  heading: Heading;
}

/**
 * `blocks` cut at each heading of `depth`: what comes before the first one
 * (`lead`), then each heading with the blocks under it. A section cut again
 * at depth 3 gives its parts.
 */
export function splitSections(
  blocks: Block[],
  depth: 2 | 3 = 2
): { lead: Block[]; sections: Section[] } {
  const lead: Block[] = [];
  const sections: Section[] = [];
  for (const block of blocks) {
    if (block.type === "heading" && block.depth === depth) {
      sections.push({ heading: block, blocks: [] });
    } else {
      (sections.at(-1)?.blocks ?? lead).push(block);
    }
  }
  return { lead, sections };
}

/** The inline nodes of each paragraph among `blocks`, in order. */
export function paragraphs(blocks: Block[]): Inline[][] {
  return blocks.flatMap((block) =>
    block.type === "paragraph" ? [block.children] : []
  );
}

/**
 * A section's opening paragraph, which a layout shows as its statement,
 * and the blocks after it. No opening paragraph: no statement.
 */
export function openingParagraph(blocks: Block[]): {
  opening: Inline[] | null;
  rest: Block[];
} {
  const [first, ...rest] = blocks;
  return first?.type === "paragraph"
    ? { opening: first.children, rest }
    : { opening: null, rest: blocks };
}

/** The words of paragraphs, headings and list items, as one line. */
export function blocksText(blocks: Block[]): string {
  return blocks
    .flatMap((block) =>
      block.type === "list"
        ? block.items.map((item) => plainText(item.children))
        : [plainText(block.children)]
    )
    .join(" ");
}

/**
 * A lone list whose items each open with a bold figure ("**1,500+**
 * participantes ..."), as numerals and their labels; null for anything
 * else, which a layout then shows as plain Markdown.
 */
export function listStats(
  blocks: Block[]
): { label: string; value: string }[] | null {
  const [list, ...others] = blocks;
  if (list?.type !== "list" || others.length > 0) {
    return null;
  }
  const stats = list.items.flatMap(({ children: [figure, ...rest], items }) => {
    const label = plainText(rest).trim();
    return figure?.type === "strong" && label && items.length === 0
      ? [{ value: plainText(figure.children).trim(), label }]
      : [];
  });
  return stats.length === list.items.length ? stats : null;
}
