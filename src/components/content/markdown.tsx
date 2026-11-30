import type { Block, Inline, ListItem } from "@/content/markdown";
import { cn } from "@/lib/utils";
import { localizeHref } from "@/paraglide/runtime.js";

/**
 * A page's Markdown (src/content/markdown.ts), as React. Site links follow
 * the page's language (`/entrenamiento` is `/en/training` on English pages);
 * they are plain links, each page being prerendered HTML.
 */
export function Markdown({
  blocks,
  className,
  lang,
}: Readonly<{ blocks: Block[]; className?: string; lang?: string }>) {
  return (
    <div className={cn("text-lg leading-relaxed", className)} lang={lang}>
      {blocks.map((block) => (
        <MarkdownBlock block={block} key={block.key} />
      ))}
    </div>
  );
}

const HEADING = {
  2: "font-ui text-foreground mt-12 mb-4 scroll-mt-24 text-2xl font-semibold",
  3: "font-ui text-foreground mt-8 mb-3 scroll-mt-24 text-xl font-semibold",
  4: "font-ui text-foreground mt-6 mb-2 text-lg font-semibold",
};
const HEADING_TAG = { 2: "h2", 3: "h3", 4: "h4" } satisfies Record<
  2 | 3 | 4,
  "h2" | "h3" | "h4"
>;

function MarkdownBlock({ block }: Readonly<{ block: Block }>) {
  if (block.type === "heading") {
    const Tag = HEADING_TAG[block.depth];
    return (
      <Tag className={HEADING[block.depth]} id={block.id}>
        <Inlines nodes={block.children} />
      </Tag>
    );
  }
  if (block.type === "list") {
    return <List items={block.items} ordered={block.ordered} />;
  }
  return (
    <p className="my-4">
      <Inlines nodes={block.children} />
    </p>
  );
}

function List({
  items,
  ordered,
  nested = false,
}: Readonly<{ items: ListItem[]; ordered: boolean; nested?: boolean }>) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag
      className={cn(
        "space-y-2 pl-6",
        ordered ? "list-decimal" : "list-disc",
        nested ? "mt-2 list-[circle]" : "my-4"
      )}
    >
      {items.map((item) => (
        <li key={item.key}>
          <Inlines nodes={item.children} />
          {item.items.length > 0 ? (
            <List items={item.items} nested ordered={false} />
          ) : null}
        </li>
      ))}
    </Tag>
  );
}

/** A paragraph's inline nodes alone, for a block that sets its own type. */
export function Inlines({ nodes }: Readonly<{ nodes: Inline[] }>) {
  return nodes.map((node) => <InlineNode key={node.key} node={node} />);
}

function InlineNode({ node }: Readonly<{ node: Inline }>) {
  if (node.type === "text") {
    return node.value;
  }
  if (node.type === "strong") {
    return (
      <strong className="font-semibold">
        <Inlines nodes={node.children} />
      </strong>
    );
  }
  if (node.type === "em") {
    return (
      <em>
        <Inlines nodes={node.children} />
      </em>
    );
  }
  const href = node.href.startsWith("/") ? localizeHref(node.href) : node.href;
  return (
    // 44 px tall, like every control on a phone (brief 01).
    <a
      className="text-primary inline-flex min-h-11 items-center font-medium underline underline-offset-4"
      href={href}
    >
      <Inlines nodes={node.children} />
    </a>
  );
}
