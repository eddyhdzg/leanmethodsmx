/**
 * The Markdown the content pages are written in: a small, closed subset that
 * the Google Docs sync writes and a person can still edit by hand.
 *
 * Blocks: `##`, `###` and `####` headings, paragraphs, `-` lists (one nested
 * level, two spaces) and `1.` lists. Inline: `**bold**`, `*italic*` and
 * `[text](href)`. Anything else, a WordPress shortcode or raw HTML included,
 * is an error with its line number, so it can never reach a page.
 *
 * The result is plain data (no HTML strings): pages render it with React,
 * which escapes every character.
 */

// Every node carries a `key`, unique among its siblings and stable for the
// same source (line and column), for React lists.
export type Inline =
  | { type: "text"; key: string; value: string }
  | { type: "strong"; key: string; children: Inline[] }
  | { type: "em"; key: string; children: Inline[] }
  | { type: "link"; key: string; href: string; children: Inline[] };

export interface ListItem {
  children: Inline[];
  items: ListItem[];
  key: string;
}

export type Block =
  | {
      type: "heading";
      key: string;
      depth: 2 | 3 | 4;
      /** The anchor, e.g. `mensaje-del-director`. */
      id: string;
      text: string;
      children: Inline[];
    }
  | { type: "paragraph"; key: string; children: Inline[] }
  | { type: "list"; key: string; ordered: boolean; items: ListItem[] };

interface MarkdownIssue {
  line: number;
  message: string;
}

export interface ParsedMarkdown {
  blocks: Block[];
  issues: MarkdownIssue[];
}

const HEADING = /^(?<hashes>#{1,6})\s+(?<text>.*)$/u;
const LIST_ITEM = /^(?<indent> *)(?<marker>-|\d+\.)\s+(?<text>.*)$/u;
// `[word ...]` not followed by `(`: a shortcode, never a link.
const SHORTCODE = /\[\/?[a-z_][\w-]*(?:\s[^\]]*)?\](?!\()/iu;
const HTML_TAG = /<\/?[a-z][^>]*>/iu;
const HREF =
  /^(?:https?:\/\/\S+|mailto:\S+|tel:\+?\d+|\/[\w\-/]*(?:#[\w-]+)?|#[\w-]+)$/u;
const INLINE =
  /\[(?<label>[^\]]+)\]\((?<href>[^)\s]+)\)|\*\*(?<strong>.+?)\*\*|\*(?<em>[^*\s][^*]*?)\*/u;

/** `Mensaje del director` → `mensaje-del-director`. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "");
}

/** The words of a node tree, for headings, search and plain text. */
export function plainText(nodes: Inline[]): string {
  return nodes
    .map((node) =>
      node.type === "text" ? node.value : plainText(node.children)
    )
    .join("");
}

function inlineNode(
  groups: Record<string, string | undefined>,
  key: string,
  issues: string[]
): Inline {
  const { label, href, strong, em } = groups;
  const inner = `${key}.`;
  if (label !== undefined && href !== undefined) {
    if (!HREF.test(href)) {
      issues.push(`link "${href}" is not an http(s), mailto, tel or site path`);
    }
    return {
      type: "link",
      key,
      href,
      children: parseInline(label, issues, inner),
    };
  }
  if (strong !== undefined) {
    return {
      type: "strong",
      key,
      children: parseInline(strong, issues, inner),
    };
  }
  return { type: "em", key, children: parseInline(em ?? "", issues, inner) };
}

/**
 * Inline syntax, left to right; unmatched markers stay literal text. Keys
 * are `prefix` plus the node's offset in `source`.
 */
export function parseInline(
  source: string,
  issues: string[] = [],
  prefix = ""
): Inline[] {
  const nodes: Inline[] = [];
  let offset = 0;
  let rest = source;
  let match = INLINE.exec(rest);
  while (match?.groups) {
    if (match.index > 0) {
      const value = rest.slice(0, match.index);
      nodes.push({ type: "text", key: `${prefix}${offset}`, value });
    }
    const at = offset + match.index;
    nodes.push(inlineNode(match.groups, `${prefix}${at}`, issues));
    offset = at + match[0].length;
    rest = rest.slice(match.index + match[0].length);
    match = INLINE.exec(rest);
  }
  if (rest) {
    nodes.push({ type: "text", key: `${prefix}${offset}`, value: rest });
  }
  return nodes;
}

interface Builder {
  blocks: Block[];
  ids: Map<string, number>;
  issues: MarkdownIssue[];
  list: { key: string; ordered: boolean; items: ListItem[] } | null;
  paragraph: string[];
  /** The line the open paragraph started on. */
  paragraphLine: number;
}

function inline(builder: Builder, source: string, line: number): Inline[] {
  const problems: string[] = [];
  const nodes = parseInline(source, problems, `${line}:`);
  for (const message of problems) {
    builder.issues.push({ line, message });
  }
  return nodes;
}

function flush(builder: Builder) {
  if (builder.paragraph.length > 0) {
    const line = builder.paragraphLine;
    const text = builder.paragraph.join(" ");
    builder.blocks.push({
      type: "paragraph",
      key: `p${line}`,
      children: inline(builder, text, line),
    });
    builder.paragraph = [];
  }
  if (builder.list) {
    builder.blocks.push({ type: "list", ...builder.list });
    builder.list = null;
  }
}

function uniqueId(builder: Builder, text: string): string {
  const base = slugify(text) || "seccion";
  const seen = builder.ids.get(base) ?? 0;
  builder.ids.set(base, seen + 1);
  return seen === 0 ? base : `${base}-${seen + 1}`;
}

function addHeading(
  builder: Builder,
  hashes: string,
  text: string,
  line: number
) {
  flush(builder);
  const depth = hashes.length;
  if (depth !== 2 && depth !== 3 && depth !== 4) {
    builder.issues.push({
      line,
      message:
        depth === 1
          ? "use ## for a section: the page title is the front matter title"
          : "use ##, ### or #### for headings",
    });
    return;
  }
  const children = inline(builder, text.trim(), line);
  const plain = plainText(children).trim();
  if (!plain) {
    builder.issues.push({ line, message: "empty heading" });
    return;
  }
  builder.blocks.push({
    type: "heading",
    key: `h${line}`,
    depth,
    id: uniqueId(builder, plain),
    text: plain,
    children,
  });
}

function addListItem(
  builder: Builder,
  indent: string,
  marker: string,
  text: string,
  line: number
) {
  if (builder.paragraph.length > 0) {
    flush(builder);
  }
  const ordered = marker !== "-";
  const item: ListItem = {
    key: `i${line}`,
    children: inline(builder, text.trim(), line),
    items: [],
  };
  const parent = builder.list?.items.at(-1);
  if (indent.length >= 2 && parent) {
    parent.items.push(item);
    return;
  }
  if (indent.length >= 2) {
    builder.issues.push({
      line,
      message: "a nested item needs an item above it",
    });
  }
  if (builder.list && builder.list.ordered !== ordered) {
    flush(builder);
  }
  builder.list ??= { key: `l${line}`, ordered, items: [] };
  builder.list.items.push(item);
}

function addText(builder: Builder, text: string, line: number) {
  const last = builder.list?.items.at(-1);
  if (last) {
    // A wrapped line continues the item above it.
    last.children.push(
      { type: "text", key: `${line}:-`, value: " " },
      ...inline(builder, text.trim(), line)
    );
    return;
  }
  if (builder.paragraph.length === 0) {
    builder.paragraphLine = line;
  }
  builder.paragraph.push(text.trim());
}

function checkLine(builder: Builder, text: string, line: number) {
  if (SHORTCODE.test(text)) {
    builder.issues.push({
      line,
      message: "a [shortcode] or [bracketed text] is left in the text",
    });
  }
  if (HTML_TAG.test(text)) {
    builder.issues.push({ line, message: "raw HTML is not allowed" });
  }
}

/** Parses `source`. `firstLine` numbers the issues (front matter offset). */
export function parseMarkdown(source: string, firstLine = 1): ParsedMarkdown {
  const builder: Builder = {
    blocks: [],
    issues: [],
    paragraph: [],
    paragraphLine: firstLine,
    list: null,
    ids: new Map(),
  };
  const lines = source.split("\n");
  for (const [index, raw] of lines.entries()) {
    const line = firstLine + index;
    const text = raw.trimEnd();
    checkLine(builder, text, line);
    const heading = HEADING.exec(text)?.groups;
    const item = LIST_ITEM.exec(text)?.groups;
    if (!text.trim()) {
      flush(builder);
    } else if (heading) {
      addHeading(builder, heading.hashes ?? "", heading.text ?? "", line);
    } else if (item) {
      addListItem(
        builder,
        item.indent ?? "",
        item.marker ?? "-",
        item.text ?? "",
        line
      );
    } else {
      addText(builder, text, line);
    }
  }
  flush(builder);
  return { blocks: builder.blocks, issues: builder.issues };
}

/** The `##` headings, in order. */
export function sectionTitles(blocks: Block[]): string[] {
  return blocks.flatMap((block) =>
    block.type === "heading" && block.depth === 2 ? [block.text] : []
  );
}

type Heading = Extract<Block, { type: "heading" }>;
type Link = Extract<Inline, { type: "link" }>;

/** A heading and the blocks under it, up to the next heading. */
interface OutlinePart {
  blocks: Block[];
  heading: Heading;
}

/** A `##` section: its blocks before the first `###`, then each `###`. */
export interface OutlineSection extends OutlinePart {
  parts: OutlinePart[];
}

/**
 * A page's blocks by heading, for a page that lays its sections out itself
 * (the home page): the blocks before the first `##`, then each `##` and its
 * `###` parts. A `####` stays a block of the part it is in.
 */
export function outline(blocks: Block[]): {
  intro: Block[];
  sections: OutlineSection[];
} {
  const intro: Block[] = [];
  const sections: OutlineSection[] = [];
  for (const block of blocks) {
    const section = sections.at(-1);
    if (block.type === "heading" && block.depth === 2) {
      sections.push({ heading: block, blocks: [], parts: [] });
    } else if (block.type === "heading" && block.depth === 3 && section) {
      section.parts.push({ heading: block, blocks: [] });
    } else {
      const holder = section?.parts.at(-1) ?? section;
      (holder ? holder.blocks : intro).push(block);
    }
  }
  return { intro, sections };
}

/** The inline nodes of each paragraph among `blocks`, in order. */
export function paragraphs(blocks: Block[]): Inline[][] {
  return blocks.flatMap((block) =>
    block.type === "paragraph" ? [block.children] : []
  );
}

/** Every link among `nodes`, a bold or italic one included, in order. */
function links(nodes: Inline[]): Link[] {
  return nodes.flatMap((node) => {
    if (node.type === "text") {
      return [];
    }
    return node.type === "link" ? [node] : links(node.children);
  });
}

/** The first link among `blocks`' paragraphs, or `null`. */
export function firstLink(blocks: Block[]): Link | null {
  return links(paragraphs(blocks).flat())[0] ?? null;
}

/** Every link target, for the broken-link check. */
export function linkTargets(blocks: Block[]): string[] {
  const fromInline = (nodes: Inline[]): string[] =>
    nodes.flatMap((node) => {
      if (node.type === "text") {
        return [];
      }
      const inner = fromInline(node.children);
      return node.type === "link" ? [node.href, ...inner] : inner;
    });
  const fromItems = (items: ListItem[]): string[] =>
    items.flatMap((item) => [
      ...fromInline(item.children),
      ...fromItems(item.items),
    ]);
  return blocks.flatMap((block) => {
    if (block.type === "list") {
      return fromItems(block.items);
    }
    return fromInline(block.children);
  });
}
