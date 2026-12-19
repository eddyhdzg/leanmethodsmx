import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  chunkFallback,
  keepPrerendered,
  reloadForStaleChunk,
} from "./chunk-reload";

// A tab opened before a deploy asks for chunks the deploy removed: it reloads
// into the current build, once a session for a page and a file, so a file
// that never loads shows its error instead of reloading forever. The code
// runs in the browser; here each test stubs navigator, location and
// sessionStorage in Node.

const chunk = (file: string) =>
  `Failed to fetch dynamically imported module: https://example.com/assets/${file}`;

// What Chrome, Firefox and Safari throw when a dynamic import's file is gone.
const CHROME = chunk("lead-form-B1x2.js");
const FIREFOX =
  "error loading dynamically imported module: https://example.com/assets/lead-form-B1x2.js";
const SAFARI = "Importing a module script failed.";

/** A tab on `pathname` with an empty session. */
function stubBrowser(pathname = "/contacto") {
  const stored = new Map<string, string>();
  const nav = { onLine: true };
  const loc = { pathname, reload: vi.fn() };
  vi.stubGlobal("navigator", nav);
  vi.stubGlobal("location", loc);
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => {
      stored.set(key, value);
    },
  });
  return { nav, loc, stored };
}

/** What a browser throws at a page whose site data is blocked. */
const denied = () => {
  throw new DOMException("The operation is insecure.", "SecurityError");
};

/** Storage every browser can refuse: blocked outright, unreadable, or full. */
const BROKEN_STORAGE: Record<string, () => void> = {
  blocked: () => {
    // Even reading window.sessionStorage throws. Stubbed first, so
    // vi.unstubAllGlobals puts Node's own back.
    vi.stubGlobal("sessionStorage", null);
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get: denied,
    });
  },
  unreadable: () => {
    vi.stubGlobal("sessionStorage", { getItem: denied, setItem: denied });
  },
  full: () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => null,
      setItem: () => {
        throw new DOMException(
          "The quota has been exceeded.",
          "QuotaExceededError"
        );
      },
    });
  },
};

const PENDING = Symbol("pending");
const pending: Promise<typeof PENDING> = Promise.resolve(PENDING);

/**
 * The promise's value once every queued microtask has run, or PENDING: a
 * settled promise wins the race against the resolved sentinel, being first.
 */
async function settled<T>(
  promise: Promise<T>
): Promise<Awaited<T> | typeof PENDING> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  return Promise.race([promise, pending]);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("reloadForStaleChunk", () => {
  it("reloads for each browser's stale chunk, then never again for that page and file", () => {
    for (const message of [CHROME, FIREFOX, SAFARI]) {
      const tab = stubBrowser();
      expect(reloadForStaleChunk(new TypeError(message)), message).toBe(true);
      expect(reloadForStaleChunk(new TypeError(message)), message).toBe(false);
      expect(tab.loc.reload, message).toHaveBeenCalledOnce();
    }
  });

  it("guards each page and each file on its own", () => {
    const tab = stubBrowser("/contacto");
    expect(reloadForStaleChunk(new TypeError(chunk("a.js")))).toBe(true);
    expect(reloadForStaleChunk(new TypeError(chunk("b.js")))).toBe(true);
    tab.loc.pathname = "/entrenamiento";
    expect(reloadForStaleChunk(new TypeError(chunk("a.js")))).toBe(true);
    expect(tab.loc.reload).toHaveBeenCalledTimes(3);
  });

  it("leaves every other failure alone, and keeps no guard for it", () => {
    const tab = stubBrowser();
    for (const error of [
      CHROME,
      { message: CHROME },
      null,
      new Error("Network request failed"),
      new TypeError("Cannot read properties of undefined (reading 'default')"),
    ]) {
      expect(reloadForStaleChunk(error)).toBe(false);
    }
    expect(tab.loc.reload).not.toHaveBeenCalled();
    expect(tab.stored.size).toBe(0);
  });

  it("waits offline, so the page can still reload once it is back online", () => {
    const tab = stubBrowser();
    tab.nav.onLine = false;
    expect(reloadForStaleChunk(new TypeError(CHROME))).toBe(false);
    expect(tab.loc.reload).not.toHaveBeenCalled();
    tab.nav.onLine = true;
    expect(reloadForStaleChunk(new TypeError(CHROME))).toBe(true);
    expect(tab.loc.reload).toHaveBeenCalledOnce();
  });

  it("never reloads when the session cannot hold the guard", () => {
    for (const [name, breakStorage] of Object.entries(BROKEN_STORAGE)) {
      const tab = stubBrowser();
      breakStorage();
      expect(reloadForStaleChunk(new TypeError(CHROME)), name).toBe(false);
      expect(tab.loc.reload, name).not.toHaveBeenCalled();
    }
  });
});

describe("chunkFallback", () => {
  it("never settles while the page reloads for a stale chunk", async () => {
    const tab = stubBrowser();
    expect(await settled(chunkFallback(new TypeError(SAFARI)))).toBe(PENDING);
    expect(tab.loc.reload).toHaveBeenCalledOnce();
  });

  it("renders nothing for anything else, a file that keeps failing included", async () => {
    const tab = stubBrowser();
    const stale = new TypeError(CHROME);
    expect(reloadForStaleChunk(stale)).toBe(true);
    const fallbacks = [new Error("boom"), stale].map((error) =>
      chunkFallback(error)
    );
    const states = await Promise.all(fallbacks.map((each) => settled(each)));
    expect(states).not.toContain(PENDING);
    for (const { default: Unloaded } of await Promise.all(fallbacks)) {
      const props = { open: true, onOpenChange: vi.fn() };
      expect(renderToStaticMarkup(createElement(Unloaded, props))).toBe("");
    }
    expect(tab.loc.reload).toHaveBeenCalledOnce();
  });
});

describe("keepPrerendered", () => {
  it("never settles, so the prerendered block stays, and reloads only for a stale chunk", async () => {
    const tab = stubBrowser();
    expect(await settled(keepPrerendered(new Error("boom")))).toBe(PENDING);
    expect(tab.loc.reload).not.toHaveBeenCalled();
    expect(await settled(keepPrerendered(new TypeError(FIREFOX)))).toBe(
      PENDING
    );
    expect(tab.loc.reload).toHaveBeenCalledOnce();
  });
});
