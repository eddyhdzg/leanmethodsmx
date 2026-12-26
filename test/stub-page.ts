import type { ReactNode } from "react";
import { act } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { onTestFinished, vi } from "vitest";
import { urlPatterns } from "@/i18n/url-patterns";
import type { Locale } from "@/paraglide/runtime.js";
import {
  urlPatterns as compiled,
  overwriteGetLocale,
} from "@/paraglide/runtime.js";

// The unit project runs in Node, without a DOM (docs/STACK.md bans jsdom), so
// a component test draws on this stand-in page with React's own client.

// The unit tests compile Paraglide with English off (vitest.config.ts). With
// FEATURE_EN's patterns in its runtime, a component drawn in English links to
// English pages, as it does in production.
compiled.splice(0, compiled.length, ...urlPatterns(true));

/** An element or a run of text: what React writes, and what a test reads. */
class StubNode extends EventTarget {
  readonly #attributes = new Map<string, string>();
  readonly childNodes: StubNode[] = [];
  /** No focus moves here: a test asks which node was told to take it. */
  readonly focus = vi.fn();
  readonly nodeName: string;
  readonly nodeType = 1;
  readonly ownerDocument = document;
  parentElement: StubNode | null = null;
  readonly style = {};
  readonly tagName: string;
  #text = "";

  constructor(name = "div") {
    super();
    this.nodeName = name;
    this.tagName = name;
  }

  get textContent(): string {
    return (
      this.#text + this.childNodes.map((node) => node.textContent).join("")
    );
  }

  set textContent(text: string) {
    this.#text = text;
  }

  appendChild(node: StubNode) {
    this.childNodes.push(node);
    node.parentElement = this;
  }

  removeChild(node: StubNode) {
    this.childNodes.splice(this.childNodes.indexOf(node), 1);
  }

  getAttribute(name: string): string | null {
    return this.#attributes.get(name) ?? null;
  }

  /** React hands over `aria-pressed={false}` as it is: the DOM writes "false". */
  setAttribute(name: string, value: unknown) {
    this.#attributes.set(name, String(value));
  }

  /** By tag name only. */
  querySelectorAll(name: string): StubNode[] {
    return this.childNodes.flatMap((node) => [
      ...(node.nodeName === name ? [node] : []),
      ...node.querySelectorAll(name),
    ]);
  }

  querySelector(name: string): StubNode | null {
    return this.querySelectorAll(name)[0] ?? null;
  }

  /** By tag name only. */
  closest(name: string): StubNode | null {
    return this.nodeName === name
      ? this
      : (this.parentElement?.closest(name) ?? null);
  }
}

/** <html>, down to what `src/lib/theme.ts` asks of it: its classes. */
function stubDocumentElement() {
  const classes = new Set<string>();
  return {
    classList: {
      contains: (name: string) => classes.has(name),
      toggle: (name: string, on: boolean) =>
        on ? classes.add(name) : classes.delete(name),
    },
  };
}

/** An empty page. The test undoes it with `vi.unstubAllGlobals()`. */
export function stubPage(): HTMLDivElement {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("location", new URL("https://example.com/"));
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), {
      createElement: (name: string) => new StubNode(name),
      createElementNS: (_: string, name: string) => new StubNode(name),
      createTextNode: (textContent: string) =>
        Object.assign(new StubNode("#text"), { textContent }),
      documentElement: stubDocumentElement(),
    })
  );
  vi.stubGlobal("Element", StubNode);
  vi.stubGlobal("HTMLDivElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", vi.fn());
  return new HTMLDivElement();
}

let shown: { page: HTMLDivElement; root: Root } | null = null;

function mount() {
  const page = stubPage();
  const root = createRoot(page);
  onTestFinished(async () => {
    await act(() => root.unmount());
    vi.unstubAllGlobals();
    shown = null;
  });
  return { page, root };
}

/** Draws `node` in `locale` on this test's page, over what it drew before. */
export async function draw(
  node: ReactNode,
  locale: Locale = "es"
): Promise<HTMLDivElement> {
  shown ??= mount();
  const { page, root } = shown;
  overwriteGetLocale(() => locale);
  await act(() => root.render(node));
  return page;
}
