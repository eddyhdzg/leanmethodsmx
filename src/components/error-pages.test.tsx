import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reloadForStaleChunk } from "@/lib/chunk-reload";
import type { Locale } from "@/paraglide/runtime.js";
import {
  deLocalizeUrl,
  locales,
  localizeHref,
  localizeUrl,
  overwriteGetLocale,
} from "@/paraglide/runtime.js";
import { draw } from "../../test/stub-page";
import { NotFound } from "./not-found";
import { RouteError } from "./route-error";

// Its own rules (which errors, once a session) are chunk-reload.test.ts's.
vi.mock("@/lib/chunk-reload", () => ({ reloadForStaleChunk: vi.fn() }));

const WORDS = {
  es: {
    errorBody:
      "No pudimos mostrar esta página. Intenta de nuevo en unos minutos.",
    errorTitle: "Algo salió mal",
    home: "Volver al inicio",
    homePath: "/",
    notFoundBody: "La página que buscas no existe o cambió de dirección.",
    notFoundTitle: "Página no encontrada",
    search: "Buscar",
  },
  en: {
    errorBody:
      "We could not show this page. Please try again in a few minutes.",
    errorTitle: "Something went wrong",
    home: "Back to home",
    homePath: "/en",
    notFoundBody: "The page you are looking for does not exist or has moved.",
    notFoundTitle: "Page not found",
    search: "Search",
  },
} satisfies Record<Locale, Record<string, string>>;

describe("NotFound", () => {
  /** The 404 on a URL no route matches, its links localized as router.tsx's. */
  async function drawNotFound(locale: Locale) {
    // Before the router, which localizes the page's own URL as it loads.
    overwriteGetLocale(() => locale);
    const router = createRouter({
      defaultNotFoundComponent: NotFound,
      history: createMemoryHistory({
        initialEntries: [localizeHref("/no-existe")],
      }),
      rewrite: {
        input: ({ url }) => deLocalizeUrl(url),
        output: ({ url }) => localizeUrl(url),
      },
      routeTree: createRootRoute(),
    });
    await router.load();
    return await draw(<RouterProvider router={router} />, locale);
  }

  it.each(locales)("says in %s that the page is missing", async (locale) => {
    const page = await drawNotFound(locale);
    expect(page.querySelector("h1")?.textContent).toBe(
      WORDS[locale].notFoundTitle
    );
    expect(page.querySelector("p")?.textContent).toBe(
      WORDS[locale].notFoundBody
    );
  });

  it.each(locales)(
    "offers the home page and the search in %s",
    async (locale) => {
      const page = await drawNotFound(locale);
      const home = page.querySelector("a");
      expect(home?.textContent).toBe(WORDS[locale].home);
      expect(home?.getAttribute("href")).toBe(WORDS[locale].homePath);
      const search = page.querySelector("button");
      expect(search?.textContent).toBe(WORDS[locale].search);
      expect(
        search?.querySelector("span")?.getAttribute("class")
      ).not.toContain("sr-only");
      // The launcher opens the palette from any button that carries this.
      expect(search?.getAttribute("data-command-trigger")).toBe("");
    }
  );
});

describe("RouteError", () => {
  const error = new Error("D1_ERROR: no such table: leads");

  beforeEach(() => {
    vi.mocked(reloadForStaleChunk).mockClear();
  });

  it.each(locales)("says in %s that the page failed", async (locale) => {
    const page = await draw(
      <RouteError error={error} reset={vi.fn()} />,
      locale
    );
    expect(page.querySelector("h1")?.textContent).toBe(
      WORDS[locale].errorTitle
    );
    expect(page.querySelector("p")?.textContent).toBe(WORDS[locale].errorBody);
  });

  it.each(locales)("goes back to the home page in %s", async (locale) => {
    const page = await draw(
      <RouteError error={error} reset={vi.fn()} />,
      locale
    );
    const home = page.querySelector("a");
    expect(home?.textContent).toBe(WORDS[locale].home);
    expect(home?.getAttribute("href")).toBe(WORDS[locale].homePath);
  });

  it("never prints the error itself", async () => {
    const page = await draw(<RouteError error={error} reset={vi.fn()} />);
    expect(page.textContent).not.toContain(error.message);
  });

  it("hands each error over once, for the stale chunk's reload", async () => {
    const next = new Error("Importing a module script failed.");
    await draw(<RouteError error={error} reset={vi.fn()} />);
    await draw(<RouteError error={error} reset={vi.fn()} />);
    await draw(<RouteError error={next} reset={vi.fn()} />);
    expect(vi.mocked(reloadForStaleChunk).mock.calls).toEqual([
      [error],
      [next],
    ]);
  });
});
