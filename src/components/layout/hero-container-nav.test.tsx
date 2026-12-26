import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import photo from "@/assets/fotos/consultoria/hero-consultoria.jpg?w=768;1024&quality=45&picture";
import type { Locale } from "@/paraglide/runtime.js";
import { locales, overwriteGetLocale } from "@/paraglide/runtime.js";
import { draw } from "../../../test/stub-page";
import { Container, Section } from "./container";
import { Hero } from "./hero";
import { NAV_LINKS } from "./nav-links";
import { SearchButton } from "./search-button";

const classes = (node: Element | null | undefined) =>
  node?.getAttribute("class")?.split(" ") ?? [];
const texts = (nodes: Iterable<Node> = []) =>
  [...nodes].map((node) => node.textContent);

describe("Hero", () => {
  /** What lays out the hero: its column of words, then its image. */
  const grid = (page: HTMLElement) => page.querySelector("div");
  const columns = (page: HTMLElement) =>
    classes(grid(page)).filter((name) => name.includes("grid-cols"));

  it.each([
    {
      given: "a title alone",
      hero: <Hero title="Green Belt" />,
      shown: ["Green Belt"],
    },
    {
      given: "an eyebrow",
      hero: <Hero eyebrow="Certificación" title="Green Belt" />,
      shown: ["Certificación", "Green Belt"],
    },
    {
      given: "a lead",
      hero: <Hero title="Green Belt">54 horas.</Hero>,
      shown: ["Green Belt", "54 horas."],
    },
    {
      given: "actions",
      hero: <Hero actions={<b>Ver fechas</b>} title="Green Belt" />,
      shown: ["Green Belt", "Ver fechas"],
    },
    {
      given: "all of them",
      hero: (
        <Hero
          actions={<b>Ver fechas</b>}
          eyebrow="Certificación"
          title="Green Belt"
        >
          54 horas.
        </Hero>
      ),
      shown: ["Certificación", "Green Belt", "54 horas.", "Ver fechas"],
    },
  ])(
    "given $given, has one h1, its title, and no empty box",
    async ({ hero, shown }) => {
      const page = await draw(hero);
      expect(texts(page.querySelectorAll("h1"))).toEqual(["Green Belt"]);
      const words = grid(page)?.querySelector("div");
      expect(texts(words?.childNodes)).toEqual(shown);
    }
  );

  it("without an image, is one column with no <img>", async () => {
    const page = await draw(<Hero title="Green Belt" />);
    expect(page.querySelector("img")).toBeNull();
    expect(classes(grid(page))).toContain("grid");
    expect(columns(page)).toEqual([]);
  });

  it("with an image, loads it first, in two columns from md", async () => {
    const page = await draw(
      <Hero image={{ alt: "Un aula", source: photo }} title="Green Belt" />
    );
    const image = grid(page)?.querySelector("img");
    expect(image?.getAttribute("alt")).toBe("Un aula");
    expect(image?.getAttribute("src")).toBe(photo.img.src);
    expect(image?.getAttribute("loading")).toBe("eager");
    expect(image?.getAttribute("fetchPriority")).toBe("high");
    expect(classes(grid(page))).toContain("grid");
    expect(columns(page)).toEqual(["md:grid-cols-2"]);
  });

  it("puts the caller's classes on its section", async () => {
    // As content-page.tsx does: the text under the hero brings its own space.
    const page = await draw(
      <Hero className="pb-0 md:pb-0" title="Green Belt" />
    );
    expect(classes(page.querySelector("section"))).toEqual(
      expect.arrayContaining(["py-12", "md:py-20", "pb-0", "md:pb-0"])
    );
  });
});

describe("Container and Section", () => {
  it.each([
    {
      Box: Container,
      name: "Container",
      own: ["mx-auto", "w-full", "max-w-6xl", "px-4", "md:px-6"],
      tag: "div",
    },
    {
      Box: Section,
      name: "Section",
      own: ["py-12", "md:py-20"],
      tag: "section",
    },
  ])(
    "$name is a $tag with its own classes plus the caller's",
    async ({ Box, own, tag }) => {
      const page = await draw(
        <Box className="bg-muted" id="metodo">
          El método
        </Box>
      );
      const box = page.querySelector(tag);
      expect(box?.textContent).toBe("El método");
      expect(box?.getAttribute("id")).toBe("metodo");
      expect(classes(box)).toEqual(
        expect.arrayContaining([...own, "bg-muted"])
      );
    }
  );
});

describe("SearchButton", () => {
  const LABEL = { es: "Buscar", en: "Search" } satisfies Record<Locale, string>;

  it("is a button that opens a dialog, marked for the search launcher", async () => {
    const page = await draw(<SearchButton />);
    const button = page.querySelector("button");
    expect(button?.getAttribute("type")).toBe("button");
    expect(button?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button?.getAttribute("data-command-trigger")).toBe("");
    const icon = button?.querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
  });

  it.each(locales)(
    "is named in %s, on screen only where it is labeled",
    async (locale) => {
      const page = await draw(
        <>
          <SearchButton />
          <SearchButton withLabel />
        </>,
        locale
      );
      const labels = [...page.querySelectorAll("button")].map((button) => {
        const label = button.querySelector("span");
        return [button.textContent, label?.getAttribute("class")];
      });
      expect(labels).toEqual([
        [LABEL[locale], "sr-only"],
        [LABEL[locale], ""],
      ]);
    }
  );

  it("calls onClick on a click", async () => {
    const onClick = vi.fn();
    const page = await draw(<SearchButton onClick={onClick} />);
    expect(onClick).not.toHaveBeenCalled();
    // As React hears it: at the page's root.
    const click = new Event("click");
    Object.defineProperty(click, "target", {
      value: page.querySelector("button"),
    });
    await act(() => {
      page.dispatchEvent(click);
    });
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("NAV_LINKS", () => {
  const PAGES = [
    { to: "/", es: "Inicio", en: "Home" },
    { to: "/consultoria", es: "Consultoría", en: "Consulting" },
    { to: "/entrenamiento", es: "Entrenamiento", en: "Training" },
    { to: "/quienes-somos", es: "Quiénes somos", en: "About us" },
    { to: "/contacto", es: "Contacto", en: "Contact" },
  ];

  it.each(locales)("names the five pages in %s, in order", (locale) => {
    overwriteGetLocale(() => locale);
    expect(NAV_LINKS.map(({ label, to }) => [to, label()])).toEqual(
      PAGES.map((page) => [page.to, page[locale]])
    );
  });
});
