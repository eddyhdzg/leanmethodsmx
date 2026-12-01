import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Footer } from "./footer";
import { Header } from "./header";
import { PreFooter } from "./pre-footer";

const CLASS_ATTRIBUTE = /class="(?<names>[^"]*)"/u;
const DESKTOP_NAV = /<nav aria-label="Principal".*?<\/nav>/u;
const HOME_IS_CURRENT = /<a [^>]*href="\/"[^>]*aria-current="page"/u;
const CTA_TITLE =
  /<h2 class="font-title-caps[^"]*">¿Listo para resolverlo con Lean Methods\?<\/h2>/u;
/** The band's button: its label, then the chevron. */
const CONTACT_BUTTON = /href="\/contacto"[^>]*>Contacto<svg/u;
/** A paragraph element (not the chevron's <path>). */
const PARAGRAPH = /<p[\s>]/u;
const LOGO_IN_FOOTER = /<footer.*?<svg[^>]*role="img"/u;
/** The language switch while English is off: a muted, inert button. */
const LANGUAGE_SOON =
  /<button aria-disabled="true" aria-label="EN, English, coming soon"[^>]*>EN<\/button>/u;
/** The footer's switch, labeled, while English is off (the unit tests). */
const FOOTER_LANGUAGE_SOON =
  /<button aria-disabled="true" aria-label="English, coming soon"[^>]*>English<\/button>/u;
/** Any link to an English page. */
const EN_HREF = /href="\/en(?:\/|")/u;
/** The prerendered hamburger is off: no handler would hear a tap yet. */
const HAMBURGER_OFF = /<button aria-expanded="false"[^>]*disabled=""/u;

/** `node` rendered at `path`, in a router that knows `/` and `/contacto`. */
async function renderAt(path: string, node: ReactNode) {
  const root = createRootRoute({ component: () => node });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/" }),
      createRoute({ getParentRoute: () => root, path: "/contacto" }),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

/** The classes of the first `<tag ...>` whose attributes include `attribute`. */
function classesOf(markup: string, tag: string, attribute = ""): string[] {
  const opening =
    markup
      .split(`<${tag} `)
      .slice(1)
      .map((rest) => rest.slice(0, rest.indexOf(">")))
      .find((attributes) => attributes.includes(attribute)) ?? "";
  return opening.match(CLASS_ATTRIBUTE)?.groups?.names?.split(" ") ?? [];
}

describe("Header", () => {
  it("is white, with no border for a hero to start under", async () => {
    const out = await renderAt("/", <Header />);
    expect(classesOf(out, "header")).toEqual(["bg-background"]);
  });

  it("from 1024 px, centers a 180 px logo over an even nav row", async () => {
    const out = await renderAt("/", <Header />);
    const logo = classesOf(out, "svg", 'role="img"');
    expect(logo).toContain("w-36");
    expect(logo).toContain("lg:w-45");
    expect(classesOf(out, "div", "lg:grid-cols")).toContain(
      "lg:grid-cols-[1fr_auto_1fr]"
    );
    expect(classesOf(out, "nav", 'aria-label="Principal"')).toEqual([
      "hidden",
      "lg:block",
    ]);
    expect(classesOf(out, "ul")).toContain("justify-evenly");
    expect(out.match(DESKTOP_NAV)?.[0]).toMatch(HOME_IS_CURRENT);
  });

  it("with English off, shows the language switch disabled between search and the theme, and no /en link (brief 08)", async () => {
    const out = await renderAt("/entrenamiento/green-belt", <Header />);
    const control = LANGUAGE_SOON.exec(out)?.[0] ?? "";
    expect(control).toContain('aria-disabled="true"');
    expect(control).toContain('lang="en"');
    expect(control).toContain(">EN</button>");
    expect(control).toContain("hidden lg:inline-flex");
    expect(out).not.toMatch(EN_HREF);
    // Search, then the language, then the theme.
    expect(out.indexOf(">EN</button>")).toBeGreaterThan(out.indexOf("Buscar"));
    expect(out.indexOf(">EN</button>")).toBeLessThan(
      out.indexOf("Tema oscuro")
    );
  });

  it("below 1024 px, keeps the hamburger and moves the theme into it", async () => {
    const out = await renderAt("/", <Header />);
    expect(classesOf(out, "button", 'aria-expanded="false"')).toContain(
      "lg:hidden"
    );
    expect(out).toContain("Abrir menú");
    expect(out).toMatch(HAMBURGER_OFF);
    const theme = classesOf(out, "button", 'aria-pressed="false"');
    expect(theme).toContain("hidden");
    expect(theme).toContain("lg:inline-flex");
  });
});

describe("PreFooter", () => {
  it("closes a page with a navy band that sends to /contacto", async () => {
    const out = await renderAt("/", <PreFooter />);
    expect(classesOf(out, "section")).toContain("bg-band");
    expect(out).toMatch(CTA_TITLE);
    // The MX tagline and the button, no line of its own between them.
    expect(out).not.toMatch(PARAGRAPH);
    const button = classesOf(out, "a", 'href="/contacto"');
    expect(button).toContain("rounded-full");
    expect(button).toContain("bg-band-foreground");
    expect(button).not.toContain("bg-primary");
    expect(out).toMatch(CONTACT_BUTTON);
  });

  it("stays off /contacto, the page it links to", async () => {
    const out = await renderAt("/contacto", <PreFooter />);
    expect(out).not.toMatch(CONTACT_BUTTON);
    expect(out).not.toContain("<section");
  });
});

describe("Footer", () => {
  const contact = {
    email: "contacto@example.com",
    phone: "+52 81 0000 0000",
    address: ["Calle Ejemplo 100", "Monterrey, NL 64000", "México"],
  };

  it("is white on light, not the muted gray, with a top edge", async () => {
    const out = await renderAt("/", <Footer contact={contact} />);
    expect(classesOf(out, "footer")).toEqual(["bg-background", "border-t"]);
  });

  it("shows the logo, the site map, and the contact block in brand blue", async () => {
    const out = await renderAt("/", <Footer contact={contact} />);
    expect(out).toMatch(LOGO_IN_FOOTER);
    expect(out).toContain('aria-label="Mapa del sitio"');
    for (const href of [
      "mailto:contacto@example.com",
      "tel:+528100000000",
      "https://wa.me/528100000000",
    ]) {
      expect(classesOf(out, "a", `href="${href}"`)).toContain("text-ink");
    }
    expect(out).toContain("Calle Ejemplo 100");
  });

  it("ends with the privacy notice, then the copyright", async () => {
    const out = await renderAt("/", <Footer contact={null} />);
    expect(out.indexOf('href="/aviso-de-privacidad"')).toBeLessThan(
      out.indexOf("Todos los derechos reservados.")
    );
    expect(out).not.toContain("mailto:");
  });

  it("puts the language switch, labeled, beside the privacy notice", async () => {
    const out = await renderAt("/", <Footer contact={null} />);
    const control = FOOTER_LANGUAGE_SOON.exec(out)?.[0] ?? "";
    // Muted while English is off, though the footer's links are blue.
    expect(control).toContain("text-muted-foreground");
    expect(control).not.toContain("text-ink ");
    expect(out.indexOf('href="/aviso-de-privacidad"')).toBeLessThan(
      out.indexOf(control)
    );
    expect(out.indexOf(control)).toBeLessThan(
      out.indexOf("Todos los derechos reservados.")
    );
    expect(out).not.toMatch(EN_HREF);
  });
});
