import type { MouseEvent as ReactMouseEvent } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jumpWithoutHash } from "./jump";

// The hero's in-page links jump by hand: a hash change would make the router
// fetch the page's data again. The unit project runs in Node, without a DOM,
// so each test stubs the globals the jump touches. The click is built to
// React's own event type from lib.dom's constructors (HTMLAnchorElement,
// MouseEvent), which the stubs answer at runtime: no cast.

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * Every element on the stand-in page, the link included (a real anchor is
 * an HTMLElement too). It records what the jump does to it.
 */
class StubElement {
  readonly attributes = new Map<string, string>();
  readonly focus = vi.fn();
  readonly scrollIntoView = vi.fn();

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
}

/** CSS.escape's stand-in brackets what it escapes, so a lookup shows it ran. */
const cssEscape = (id: string) => `[${id}]`;

/** A page whose `#id` selectors find `elements`, honoring `reducedMotion`. */
function stubPage(elements: Record<string, unknown>, reducedMotion = false) {
  const byId = new Map(
    Object.entries(elements).map(([id, element]) => [
      `#${cssEscape(id)}`,
      element,
    ])
  );
  const querySelector = vi.fn((selector: string) => byId.get(selector) ?? null);
  vi.stubGlobal("HTMLElement", StubElement);
  vi.stubGlobal("HTMLAnchorElement", StubElement);
  vi.stubGlobal("MouseEvent", Event);
  vi.stubGlobal("CSS", { escape: cssEscape });
  vi.stubGlobal("document", { querySelector });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reducedMotion && query === REDUCED_MOTION,
  }));
  return { querySelector };
}

/** A plain click on a link to `hash`, as React hands it to onClick. */
function clickTo(hash: string) {
  const anchor = new HTMLAnchorElement();
  // The jump reads only the link's hash.
  anchor.hash = hash;
  const preventDefault = vi.fn();
  const event: ReactMouseEvent<HTMLAnchorElement> = {
    nativeEvent: new MouseEvent("click"),
    currentTarget: anchor,
    target: anchor,
    relatedTarget: null,
    view: { styleMedia: {}, document },
    detail: 1,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    getModifierState: () => false,
    button: 0,
    buttons: 0,
    clientX: 0,
    clientY: 0,
    movementX: 0,
    movementY: 0,
    pageX: 0,
    pageY: 0,
    screenX: 0,
    screenY: 0,
    bubbles: true,
    cancelable: true,
    defaultPrevented: false,
    eventPhase: Event.AT_TARGET,
    isTrusted: true,
    preventDefault,
    isDefaultPrevented: () => false,
    stopPropagation: () => undefined,
    isPropagationStopped: () => false,
    persist: () => undefined,
    timeStamp: 0,
    type: "click",
  };
  return { event, preventDefault };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("jumpWithoutHash", () => {
  it("leaves the jump to the browser when no HTML element has the id", () => {
    // An SVG element is an Element but not an HTMLElement.
    const page = stubPage({ logo: { tagName: "svg" } });
    for (const hash of ["#no-existe", "#logo"]) {
      const click = clickTo(hash);
      jumpWithoutHash(click.event);
      expect(click.preventDefault, hash).not.toHaveBeenCalled();
    }
    // A bare `#` never becomes a selector: querySelector("#") throws.
    page.querySelector.mockClear();
    const bare = clickTo("");
    jumpWithoutHash(bare.event);
    expect(page.querySelector).not.toHaveBeenCalled();
    expect(bare.preventDefault).not.toHaveBeenCalled();
  });

  it("keeps the hash, scrolls smoothly and focuses the target without a second scroll", () => {
    const section = new StubElement();
    stubPage({ metodo: section });
    const click = clickTo("#metodo");
    jumpWithoutHash(click.event);
    expect(click.preventDefault).toHaveBeenCalledOnce();
    expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth" });
    expect(section.getAttribute("tabindex")).toBe("-1");
    expect(section.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("jumps at once under prefers-reduced-motion", () => {
    const section = new StubElement();
    stubPage({ metodo: section }, true);
    jumpWithoutHash(clickTo("#metodo").event);
    expect(section.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto" });
  });

  it("keeps a tabindex the target already has", () => {
    const section = new StubElement();
    section.setAttribute("tabindex", "0");
    stubPage({ metodo: section });
    jumpWithoutHash(clickTo("#metodo").event);
    expect(section.getAttribute("tabindex")).toBe("0");
    expect(section.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("decodes the hash before it escapes the id into a selector", () => {
    // A link's hash comes percent-encoded: `#por-qué` reads `#por-qu%C3%A9`.
    const section = new StubElement();
    const page = stubPage({ "por-qué": section });
    const click = clickTo("#por-qu%C3%A9");
    jumpWithoutHash(click.event);
    expect(page.querySelector).toHaveBeenCalledWith("#[por-qué]");
    expect(click.preventDefault).toHaveBeenCalledOnce();
  });
});
