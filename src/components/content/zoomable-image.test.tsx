import type { ComponentProps, ReactNode } from "react";
import { act, createContext, use, useEffect } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/paraglide/runtime.js";
import { overwriteGetLocale } from "@/paraglide/runtime.js";
import { LightboxDialog } from "./lightbox-dialog";
import { ViewImageButton, ZoomableImage } from "./zoomable-image";

// The two buttons that open an image and the lightbox they open, on React's
// own client, so a tap goes through its events and state. The unit project
// runs in Node, without a DOM, so the page is a stand-in, and so is Base
// UI's Dialog. What that one does by itself (focus, Esc, the veil, the
// scroll) runs in a real browser, in e2e/lightbox.spec.ts.

type LightboxProps = ComponentProps<typeof LightboxDialog>;
type OpenState = Pick<LightboxProps, "onOpenChange" | "open">;

const DialogState = createContext<OpenState | null>(null);
/** Where the open dialog was told to hand focus back. */
const popup: { finalFocus?: LightboxProps["finalFocus"] } = {};

vi.mock("@base-ui/react/dialog", () => ({
  Dialog: {
    Backdrop: () => null,
    Close: (props: ComponentProps<"button">) => {
      const state = use(DialogState);
      return (
        <button
          {...props}
          onClick={() => state?.onOpenChange(false)}
          type="button"
        />
      );
    },
    Popup: ({
      finalFocus,
      ...props
    }: ComponentProps<"dialog"> & Pick<LightboxProps, "finalFocus">) => {
      useEffect(() => {
        popup.finalFocus = finalFocus;
      });
      return <dialog {...props} />;
    },
    Portal: ({
      children,
      keepMounted = false,
    }: {
      children: ReactNode;
      keepMounted?: boolean;
    }) => (use(DialogState)?.open || keepMounted ? children : null),
    Root: ({ children, ...state }: OpenState & { children: ReactNode }) => (
      <DialogState value={state}>{children}</DialogState>
    ),
  },
}));

/** An element or a run of text: what React writes, and what a test reads. */
class StubNode extends EventTarget {
  readonly #attributes = new Map<string, string>();
  readonly childNodes: StubNode[] = [];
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
}

const ALT = "Niveles de certificación: Yellow, Green y Black Belt";
const FULL = { height: 720, src: "/assets/diagrama-960.webp", width: 960 };
const PICTURE = {
  img: { h: 293, src: "/assets/diagrama.webp", w: 390 },
  sources: { avif: "/assets/diagrama.avif 390w" },
};
const ENLARGE = `Ampliar imagen: ${ALT}`;
const VIEW = "Ver imagen original";
const ACTUAL_SIZE = "Ver a tamaño real";
const CLOSE = "Cerrar";
const DIAGRAM = (
  <ZoomableImage alt={ALT} full={FULL} sizes="390px" source={PICTURE} />
);
const ORIGINAL = (
  <ViewImageButton alt={ALT} full={FULL}>
    {VIEW}
  </ViewImageButton>
);

let page: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), {
      createElement: (name: string) => new StubNode(name),
      createElementNS: (_: string, name: string) => new StubNode(name),
      createTextNode: (textContent: string) =>
        Object.assign(new StubNode("#text"), { textContent }),
    })
  );
  vi.stubGlobal("HTMLDivElement", StubNode);
  vi.stubGlobal("HTMLIFrameElement", vi.fn());
  page = new HTMLDivElement();
  root = createRoot(page);
});

afterEach(async () => {
  await act(() => root.unmount());
  vi.unstubAllGlobals();
});

async function draw(node: ReactNode, locale: Locale = "es") {
  overwriteGetLocale(() => locale);
  await act(() => root.render(node));
}

/** The one button with this accessible name: its label, or else its words. */
function button(name: string): HTMLButtonElement {
  const [found, ...others] = [...page.querySelectorAll("button")].filter(
    (node) => (node.getAttribute("aria-label") ?? node.textContent) === name
  );
  if (!found || others.length > 0) {
    throw new Error(`Expected one button named "${name}"`);
  }
  return found;
}

/** A click, as React hears it, at the root; then the lightbox's code loads. */
async function tap(target: HTMLButtonElement) {
  const click = new Event("click");
  Object.defineProperty(click, "target", { value: target });
  await act(() => {
    page.dispatchEvent(click);
  });
  await act(() => vi.dynamicImportSettled());
}

describe("ZoomableImage", () => {
  it.each<{ label: string; locale: Locale }>([
    { label: ENLARGE, locale: "es" },
    { label: `Enlarge image: ${ALT}`, locale: "en" },
  ])("is a button that says in $locale what it opens", async (row) => {
    await draw(DIAGRAM, row.locale);
    const trigger = button(row.label);
    expect(trigger.getAttribute("aria-label")).toBe(row.label);
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("type")).toBe("button");
  });

  it("keeps the image's alt text and hides the zoom badge", async () => {
    await draw(DIAGRAM);
    const trigger = button(ENLARGE);
    expect(trigger.querySelector("img")?.getAttribute("alt")).toBe(ALT);
    const badge = trigger.querySelector("svg")?.parentElement;
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("ViewImageButton", () => {
  it("is a button named by its words, its icon hidden", async () => {
    await draw(ORIGINAL);
    const trigger = button(VIEW);
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("type")).toBe("button");
    const icon = trigger.querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("LightboxDialog", () => {
  const lightbox = (open: boolean) => (
    <LightboxDialog
      alt={ALT}
      finalFocus={{ current: null }}
      image={FULL}
      onOpenChange={vi.fn()}
      open={open}
    />
  );

  it("renders nothing while it is closed", async () => {
    await draw(lightbox(false));
    expect(page.childNodes).toHaveLength(0);
    await draw(lightbox(true));
    expect(page.childNodes).toHaveLength(1);
    await draw(lightbox(false));
    expect(page.childNodes).toHaveLength(0);
  });

  it.each<{ actualSize: string; close: string; locale: Locale }>([
    { actualSize: ACTUAL_SIZE, close: CLOSE, locale: "es" },
    { actualSize: "View at actual size", close: "Close", locale: "en" },
  ])(
    "is named by the image's alt text, its buttons in $locale",
    async (row) => {
      await draw(lightbox(true), row.locale);
      const dialog = page.querySelector("dialog");
      expect(dialog?.getAttribute("aria-label")).toBe(ALT);
      const image = dialog?.querySelector("img");
      expect(image?.getAttribute("alt")).toBe(ALT);
      expect(image?.getAttribute("src")).toBe(FULL.src);
      for (const name of [row.close, row.actualSize]) {
        expect(button(name).getAttribute("aria-label")).toBe(name);
      }
    }
  );

  it("says whether the image is at its actual size", async () => {
    await draw(lightbox(true));
    const toggle = button(ACTUAL_SIZE);
    const image = toggle.querySelector("img");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(image?.style.width).toContain("100vw");
    await tap(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(image?.style.width).toBe("960px");
    await tap(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(image?.style.width).toContain("100vw");
  });
});

describe("opening the lightbox", () => {
  it.each([
    { name: ENLARGE, node: DIAGRAM },
    { name: VIEW, node: ORIGINAL },
  ])("a tap on $name shows it full size, until it is closed", async (row) => {
    await draw(row.node);
    expect(page.querySelector("dialog")).toBeNull();
    const trigger = button(row.name);
    await tap(trigger);
    const image = page.querySelector("dialog")?.querySelector("img");
    expect(image?.getAttribute("src")).toBe(FULL.src);
    expect(popup.finalFocus?.current).toBe(trigger);
    await tap(button(CLOSE));
    expect(page.querySelector("dialog")).toBeNull();
  });

  it("starts fitted to the screen every time", async () => {
    await draw(DIAGRAM);
    await tap(button(ENLARGE));
    await tap(button(ACTUAL_SIZE));
    expect(button(ACTUAL_SIZE).getAttribute("aria-pressed")).toBe("true");
    await tap(button(CLOSE));
    await tap(button(ENLARGE));
    expect(button(ACTUAL_SIZE).getAttribute("aria-pressed")).toBe("false");
  });
});
