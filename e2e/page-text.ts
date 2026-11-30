import type { Block, Inline, ListItem } from "../src/content/markdown";

// A page's Markdown as the runs of text a visitor reads, for the specs that
// check every word of it reaches the page.

const WHITESPACE = /\s+/gu;

export const squash = (text: string) => text.replace(WHITESPACE, " ").trim();

/** Each run of text, a link's or a bold figure's apart from the rest. */
function runs(nodes: Inline[]): string[] {
  return nodes.flatMap((node) =>
    node.type === "text" ? [node.value] : runs(node.children)
  );
}

/** A list item's runs and its sub-items', at any depth. */
function itemRuns(items: ListItem[]): string[] {
  return items.flatMap((item) => [
    ...runs(item.children),
    ...itemRuns(item.items),
  ]);
}

export function textRuns(blocks: Block[]): string[] {
  return blocks
    .flatMap((block) =>
      block.type === "list" ? itemRuns(block.items) : runs(block.children)
    )
    .map(squash)
    .filter(Boolean);
}
