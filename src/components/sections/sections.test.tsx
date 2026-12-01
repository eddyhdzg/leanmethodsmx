import { readFileSync } from "node:fs";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button-variants";
import type { FileRouteTypes } from "@/routeTree.gen";
import { Band } from "./band";
import { FlowSteps } from "./flow-steps";
import { MethodCard } from "./method-card";
import {
  BuildingStrategyIcon,
  DailyManagementIcon,
  ImplementationIcon,
  StrategicThinkingIcon,
} from "./method-icons";
import { OverlapCards } from "./overlap-cards";
import { PhotoHero } from "./photo-hero";
import { PhotoTile } from "./photo-tile";
import { StatRow } from "./stat-row";

// What `import photo from "./foto.jpg?w=640;1280;1920&picture"` resolves to.
const PHOTO = {
  sources: {
    avif: "/assets/foto-640.avif 640w, /assets/foto-1280.avif 1280w",
    webp: "/assets/foto-640.webp 640w, /assets/foto-1280.webp 1280w",
  },
  img: { src: "/assets/foto-1280.webp", w: 1280, h: 720 },
};

const CLASS_ATTRIBUTE = /class="(?<names>[^"]*)"/u;
const IN_PAGE_HREF = /href="#(?<id>[^"]+)"/u;
const HIDDEN_SVG = /<svg[^>]*aria-hidden="true"/gu;
const LIST_ITEM = /<li/gu;
const DECORATIVE_ICON = /^<svg aria-hidden="true"/u;
const HEX_COLOR = /#[0-9a-f]{3,6}\b/iu;

const html = (node: ReactNode) => renderToStaticMarkup(node);

/** Links need a router; this one only renders `node`. */
async function withRouter(node: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => node }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return html(<RouterProvider router={router} />);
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

/** PhotoTile's panel naming its text's language; an img naming one. */
const PANEL_LANG = /<div class="[^"]*bg-card\/80[^"]*" lang="es-MX">/u;
const IMG_LANG = /<img [^>]*lang=/u;
/** A veil: the one aria-hidden div over a photo. */
const VEIL_DIV = /<div aria-hidden="true"/gu;
const TEXT_SCRIM = /dark:scrim-text/gu;
/** The scrim on the h1's own parent: the box that holds the hero's text. */
const SCRIM_ON_TEXT_BOX = /<div class="[^"]*\bdark:scrim-text\b[^"]*"><h1/u;
describe("PhotoHero", () => {
  const hero = (tone?: "light" | "overlay" | "band") =>
    html(
      <PhotoHero
        image={{ alt: "Un hombre mira al horizonte", source: PHOTO }}
        subtitle="Cada problema tiene una solución"
        tagline="¿Listo para resolverlo con Lean Methods?"
        title="Consultoría"
        tone={tone}
      />
    );

  it("is the page's h1 over its LCP photo", () => {
    const out = hero();
    expect(out).toContain("Consultoría</h1>");
    expect(classesOf(out, "h1")).toContain("font-display-caps");
    expect(out).toContain('alt="Un hombre mira al horizonte"');
    expect(out).toContain('fetchPriority="high"');
    expect(out).toContain('loading="eager"');
    expect(out).toContain("¿Listo para resolverlo con Lean Methods?");
  });

  it("scrolls to what follows it, from a labelled chevron", () => {
    const out = hero();
    const target = out.match(IN_PAGE_HREF)?.groups?.id ?? "";
    expect(target).not.toBe("");
    expect(out).toContain('aria-label="Ir a la siguiente sección"');
    // The anchor is the hero's next sibling, right after its </section>,
    // and takes focus as a native jump would hand it.
    expect(out.indexOf(`id="${target}"`)).toBeGreaterThan(
      out.indexOf("</section>")
    );
    expect(out).toContain(`id="${target}" tabindex="-1"`);
  });

  it("puts navy text on the photo's light side, white text on a navy veil", () => {
    const light = hero("light");
    const overlay = hero("overlay");
    const veil = 'aria-hidden="true"';
    expect(classesOf(light, "div", veil)).not.toContain("bg-overlay/60");
    expect(classesOf(overlay, "div", veil)).toContain("bg-overlay/60");
    expect(light).toContain("text-primary");
    expect(overlay).not.toContain("text-primary");
    expect(overlay).toContain("text-band-foreground");
  });

  it("on dark, shades only behind the text, brightens the photo and never veils it", () => {
    const veil = 'aria-hidden="true"';
    for (const tone of ["light", "overlay"] as const) {
      const out = hero(tone);
      // One scrim, on the box that holds the text (the h1's own parent),
      // never on the column or the section.
      expect(out.match(TEXT_SCRIM)).toHaveLength(1);
      expect(out).toMatch(SCRIM_ON_TEXT_BOX);
      expect(classesOf(out, "div", "mx-auto")).not.toContain("dark:scrim-text");
      expect(classesOf(out, "section")).not.toContain("dark:scrim-text");
      // The scrim measures the photo by the section's width (`100cqw`).
      expect(classesOf(out, "section")).toContain("@container");
      // Nothing dark over the whole photo: a veil, if any, clears on dark.
      expect(
        classesOf(out, "div", veil).filter((name) => name.startsWith("dark:"))
      ).toEqual(tone === "overlay" ? ["dark:bg-transparent"] : []);
      expect(out).not.toContain("scrim-center");
      expect(classesOf(out, "img")).toContain("dark:brightness-[1.08]");
      expect(out).toContain("dark:text-shadow-lg");
    }
    // The light tone has no veil at all; the overlay tone one, light only.
    expect(hero("light").match(VEIL_DIV)).toBeNull();
    expect(hero("overlay").match(VEIL_DIV)).toHaveLength(1);
    // The band tone's text sits on its solid strip: no veil, no scrim.
    expect(classesOf(hero("band"), "div", veil)).toContain(
      "dark:bg-transparent"
    );
    expect(hero("band")).not.toContain("scrim-text");
  });

  it("sets the title on a solid navy band across the photo, for a printed name to hide behind", () => {
    const out = hero("band");
    const strip = classesOf(out, "div", "min-h-[11vw]");
    for (const name of ["bg-band", "dark:border-t-2", "flex", "items-center"]) {
      expect(strip).toContain(name);
    }
    // Solid: a translucent band let the printed letters show through.
    expect(strip.some((name) => name.startsWith("bg-band/"))).toBe(false);
    expect(out.indexOf("min-h-[11vw]")).toBeLessThan(out.indexOf("<h1"));
    expect(classesOf(out, "div", 'aria-hidden="true"')).toContain(
      "bg-overlay/30"
    );
    // The other tones keep their text on the photo itself.
    expect(hero("light")).not.toContain("min-h-[11vw]");
    expect(hero("overlay")).not.toContain("min-h-[11vw]");
  });
});

describe("Band", () => {
  it("dresses each variant with its tokens", () => {
    expect(classesOf(html(<Band>x</Band>), "section")).toContain(
      "bg-background"
    );
    expect(
      classesOf(html(<Band variant="muted">x</Band>), "section")
    ).toContain("bg-muted");
    const navy = classesOf(html(<Band variant="navy">x</Band>), "section");
    for (const name of [
      "bg-band",
      "text-band-foreground",
      "dark:border-t-2",
      "dark:border-brand-steel",
    ]) {
      expect(navy).toContain(name);
    }
  });

  it("titles a light band in navy, a navy band in its own text color", () => {
    expect(classesOf(html(<Band title="Clientes" />), "h2")).toContain(
      "text-primary"
    );
    const navy = classesOf(
      html(<Band title="Clientes" variant="navy" />),
      "h2"
    );
    expect(navy).toContain("font-title-caps");
    expect(navy).not.toContain("text-primary");
  });

  it("sets a decorative photo behind a veil, or without one", () => {
    const veil = 'aria-hidden="true"';
    const photo = html(
      <Band image={PHOTO} title="Metodologías que funcionan" variant="photo" />
    );
    expect(photo).toContain('alt=""');
    expect(photo).toContain('loading="lazy"');
    expect(classesOf(photo, "div", veil)).toContain("bg-overlay/60");
    // On dark, no veil: a scrim behind each piece of text (the column's
    // children), the photo a little brighter.
    expect(classesOf(photo, "div", veil)).toContain("dark:bg-transparent");
    const column = classesOf(photo, "div", "mx-auto");
    expect(column).toContain("dark:*:scrim-text");
    // Each piece reaches less above and below, so two never stack.
    expect(column).toContain("[--scrim-block:-0.75rem]");
    expect(classesOf(photo, "img")).toContain("dark:brightness-[1.08]");
    expect(classesOf(photo, "section")).toContain("dark:text-shadow-lg");
    // The scrim measures the photo by the section's width (`100cqw`).
    expect(classesOf(photo, "section")).toContain("@container");
    expect(photo).not.toContain("scrim-center");
    const bare = html(<Band image={PHOTO} overlay={false} variant="photo" />);
    expect(classesOf(bare, "div", veil)).not.toContain("bg-overlay/60");
    expect(bare).not.toContain("scrim-text");
    expect(classesOf(bare, "section")).not.toContain("@container");
  });
});

describe("OverlapCards", () => {
  const training: FileRouteTypes["to"] = "/entrenamiento";
  const card = (title: string) => ({
    eyebrow: "Te enseñamos a solucionar",
    title,
    body: "Entrenamientos con asesoría de proyectos.",
    cta: "Más información",
    to: training,
  });

  it("gives each card its eyebrow, title, text and a brand pill", async () => {
    const out = await withRouter(
      <OverlapCards
        cards={[card("Entrenamiento"), card("Consultoría")]}
        image={PHOTO}
      />
    );
    expect(out).toContain("Te enseñamos a solucionar");
    expect(out).toContain("Entrenamiento</h2>");
    const pill = classesOf(out, "a", 'href="/entrenamiento"');
    expect(pill).toContain("rounded-full");
    expect(pill).toContain("mt-auto");
    // Two "Más información" links would say nothing: each names its card.
    expect(out).toContain(
      'Más información<span class="sr-only"> Entrenamiento</span>'
    );
    expect(out).toContain('alt=""');
  });

  it("keeps two cards to the right half, spreads three", async () => {
    const two = await withRouter(
      <OverlapCards cards={[card("A"), card("B")]} image={PHOTO} />
    );
    const three = await withRouter(
      <OverlapCards cards={[card("A"), card("B"), card("C")]} image={PHOTO} />
    );
    expect(classesOf(two, "ul")).toContain("lg:ml-auto");
    expect(classesOf(three, "ul")).toContain("lg:grid-cols-3");
    expect(classesOf(three, "ul")).not.toContain("lg:ml-auto");
  });

  it("on dark, brightens the photo and never veils it", async () => {
    const out = await withRouter(
      <OverlapCards cards={[card("A"), card("B")]} image={PHOTO} />
    );
    expect(out).not.toContain("bg-overlay");
    expect(classesOf(out, "img")).toContain("dark:brightness-[1.08]");
  });
});

describe("PhotoTile", () => {
  it("titles the photo in its frosted panel", () => {
    const out = html(
      <PhotoTile
        body="Construyendo una estrategia que esté lista para su ejecución."
        image={{ alt: "Una mano firma un plan", source: PHOTO }}
        title="Planeación Estratégica"
      />
    );
    expect(out).toContain('alt="Una mano firma un plan"');
    expect(out).toContain("Planeación Estratégica</h3>");
    // The panel covers the photo's own frost (to 52.5% of its height).
    expect(classesOf(out, "div", "bg-card/80")).toContain("min-h-[53%]");
  });

  it("names the text's language on its panel, never on the photo", () => {
    const out = html(
      <PhotoTile
        body="Construyendo una estrategia."
        image={{ alt: "Una mano firma un plan", source: PHOTO }}
        lang="es-MX"
        title="Planeación Estratégica"
      />
    );
    expect(out).toMatch(PANEL_LANG);
    expect(out).not.toMatch(IMG_LANG);
  });
});

describe("MethodCard", () => {
  it("links the method with an italic label and a hidden chevron", async () => {
    const out = await withRouter(
      <MethodCard
        body="Modelo sistemático para la solución de retos."
        cta="Conoce Lean Six Sigma"
        image={{ alt: "", source: PHOTO }}
        title="Lean Six Sigma"
        to="/consultoria"
      />
    );
    expect(out).toContain("Lean Six Sigma</h3>");
    expect(classesOf(out, "a", 'href="/consultoria"')).toContain("italic");
    expect(out.match(HIDDEN_SVG)).toHaveLength(1);
  });
});

describe("StatRow", () => {
  it("reads each label before its number", () => {
    const out = html(
      <StatRow
        stats={[
          { label: "Green Belts", value: "1,813" },
          { label: "Black Belts", value: "6,458" },
        ]}
      />
    );
    expect(out.startsWith("<dl")).toBe(true);
    expect(out).toContain(">Green Belts</dt>");
    expect(out.indexOf("Green Belts")).toBeLessThan(out.indexOf("1,813"));
    expect(out).toContain(">6,458</dd>");
  });
});

describe("FlowSteps", () => {
  it("orders the steps and joins them with decorative chevrons", () => {
    const out = html(
      <FlowSteps
        steps={[
          { title: "Tu gente", body: "Aportan los conocimientos." },
          { title: "Nuestro equipo", body: "Aportamos años de experiencia." },
          { title: "Reto resuelto", body: "Juntos solucionamos problemas." },
        ]}
      />
    );
    expect(out.startsWith("<ol")).toBe(true);
    expect(out.match(LIST_ITEM)).toHaveLength(3);
    expect(out.match(HIDDEN_SVG)).toHaveLength(2);
    // Names, not headings: the list belongs to the section around it.
    expect(out).toContain("Reto resuelto</p>");
    expect(out).not.toContain("<h3");
  });
});

describe("method icons", () => {
  const sprite = readFileSync("src/assets/icons/method-icons.svg", "utf8");
  const steel = "[--method-disc:var(--brand-steel)]";
  const navy = "[--method-disc:var(--brand-navy)]";

  it("are decorative and paint with brand tokens, not the files' hex", () => {
    for (const { Icon, disc, id } of [
      {
        Icon: StrategicThinkingIcon,
        disc: steel,
        id: "pensamiento-estrategico",
      },
      {
        Icon: BuildingStrategyIcon,
        disc: steel,
        id: "construccion-de-estrategia",
      },
      {
        Icon: ImplementationIcon,
        disc: navy,
        id: "implementacion-y-transformacion",
      },
      { Icon: DailyManagementIcon, disc: navy, id: "gestion-diaria" },
    ]) {
      const out = html(<Icon />);
      expect(out).toMatch(DECORATIVE_ICON);
      expect(classesOf(out, "svg")).toContain(disc);
      // The sprite's own URL: hashed at build, its path under vitest.
      expect(out).toMatch(
        new RegExp(`<use href="[^"]*method-icons[^"]*#${id}"`, "u")
      );
      expect(out).not.toMatch(HEX_COLOR);
      expect(sprite).toContain(`<symbol id="${id}"`);
    }
  });

  it("draw from a sprite colored only by the page's variables", () => {
    // A browser drops an SVG that is not well-formed XML; a comment with
    // "--" in it is enough, so the sprite carries none.
    expect(sprite).not.toContain("<!--");
    expect(sprite).toContain('style="fill: var(--method-disc);"');
    expect(sprite).toContain('style="fill: var(--background);"');
    expect(sprite).not.toMatch(HEX_COLOR);
  });
});

describe("buttonVariants", () => {
  it("makes brand a navy italic pill that replaces the base shape", () => {
    const brand = buttonVariants({ variant: "brand" }).split(" ");
    for (const name of [
      "rounded-full",
      "font-display",
      "italic",
      "bg-primary",
      "h-12",
    ]) {
      expect(brand).toContain(name);
    }
    for (const name of ["rounded-lg", "font-ui", "h-11", "text-sm"]) {
      expect(brand).not.toContain(name);
    }
  });

  it("outlines outline-brand in navy, and leaves the default as it was", () => {
    const outline = buttonVariants({ variant: "outline-brand" }).split(" ");
    expect(outline).toContain("border-primary");
    expect(outline).not.toContain("border-transparent");
    const plain = buttonVariants().split(" ");
    expect(plain).toContain("rounded-lg");
    expect(plain).toContain("h-11");
  });

  it("lets a caller's class win over the variant's", () => {
    const inverted = buttonVariants({
      variant: "brand",
      className: "bg-band-foreground text-band",
    }).split(" ");
    expect(inverted).toContain("bg-band-foreground");
    expect(inverted).not.toContain("bg-primary");
    expect(inverted).not.toContain("text-primary-foreground");
  });
});
