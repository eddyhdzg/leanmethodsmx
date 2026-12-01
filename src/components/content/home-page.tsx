import { createIsomorphicFn } from "@tanstack/react-start";
import { lazy, Suspense } from "react";
import metodologias from "@/assets/fotos/inicio/banda-metodologias.jpg?w=640;1280;1920&picture";
import servicios from "@/assets/fotos/inicio/banda-servicios.jpg?w=640;1280;1920&picture";
import innovacion from "@/assets/fotos/inicio/innovacion-y-diseno.png?w=390;768&quality=40&picture";
import leanSixSigma from "@/assets/fotos/inicio/lean-six-sigma.png?w=390;768&quality=40&picture";
import planeacion from "@/assets/fotos/inicio/planeacion-estrategica.png?w=390;768&quality=40&picture";
import { Container } from "@/components/layout/container";
import { Band } from "@/components/sections/band";
import { OverlapCards } from "@/components/sections/overlap-cards";
import { PhotoHero } from "@/components/sections/photo-hero";
import { PhotoTile } from "@/components/sections/photo-tile";
import type { OutlineSection } from "@/content/markdown";
import { firstLink, outline, paragraphs, plainText } from "@/content/markdown";
import type { LoadedPage } from "@/content/page-data";
import type { Locale } from "@/content/schema";
import type { Section } from "@/content/sections";
import { splitSections } from "@/content/sections";
import { isPagePath } from "@/i18n/url-patterns";
import { keepPrerendered } from "@/lib/chunk-reload";
import type { HeroPhoto } from "@/lib/hero-photo";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { ClientLogoBand as ClientLogoBandNow } from "./client-logos";
import { Inlines as InlinesNow } from "./markdown";
import { Testimonials as TestimonialsNow } from "./testimonials";

/**
 * The blocks below the fold. In the browser the client logos' and the
 * testimonials' code loads after the page's own, never on the hero's
 * critical path; the testimonials' only when the Sheet has approved rows:
 * none yet. Markdown's `Inlines` and the date formatting ride in the shared
 * `page` chunk that the hero's first load needs anyway (vite.config.ts), so
 * the lazy import of ./markdown fetches only a facade that points there. The
 * server renders them at once: a `lazy` block suspends during the prerender,
 * and the HTML then carries it after the footer, hidden until an inline
 * script moves it (e2e/page-layouts.spec.ts fails on that). Start's compiler
 * keeps one branch per build and drops the other's imports, so the browser
 * loads what it did before; static imports put them on the hero's first
 * load, and CI scored / 0.93 to 0.96 with them.
 */
const belowTheFold = createIsomorphicFn()
  .server(() => ({
    ClientLogoBand: ClientLogoBandNow,
    Inlines: InlinesNow,
    Testimonials: TestimonialsNow,
  }))
  .client(() => ({
    ClientLogoBand: lazy(() =>
      import("./client-logos").then(
        (module) => ({ default: module.ClientLogoBand }),
        keepPrerendered
      )
    ),
    Inlines: lazy(() =>
      import("./markdown").then(
        (module) => ({ default: module.Inlines }),
        keepPrerendered
      )
    ),
    Testimonials: lazy(() =>
      import("./testimonials").then(
        (module) => ({ default: module.Testimonials }),
        keepPrerendered
      )
    ),
  }));
const { ClientLogoBand, Inlines, Testimonials } = belowTheFold();

/** The methods' photos, in the order content/es/inicio.md lists them. */
const TILE_PHOTOS = [
  { source: planeacion, alt: m.home_tile_planning_alt },
  { source: innovacion, alt: m.home_tile_innovation_alt },
  { source: leanSixSigma, alt: m.home_tile_lean_six_sigma_alt },
];

/**
 * A service card from its `##` section: the section's title as the italic
 * line, its `###` as the title, the first paragraph and the first link,
 * whose accessible name adds the title ("Más información sobre
 * entrenamiento", in the text's language). `null` when the text lacks one
 * of them or links outside the site, which the loader rejects
 * (src/content/load.ts) before a page could show it.
 */
function serviceCard(section: OutlineSection, locale: Locale) {
  const [part] = section.parts;
  const [body] = paragraphs(part?.blocks ?? []);
  const link = firstLink(part?.blocks ?? []);
  // The page, not its anchor: the card's button opens the page's top.
  const path = link?.href.split("#")[0] ?? "";
  if (!(part && body && link && isPagePath(path))) {
    return null;
  }
  const cta = plainText(link.children);
  return {
    eyebrow: section.heading.text,
    title: part.heading.text,
    body: plainText(body),
    cta,
    label: m.home_card_link_label(
      { text: cta, name: part.heading.text.toLowerCase() },
      { locale }
    ),
    to: path,
  };
}

/**
 * Inicio, as leanmethods.com.mx lays it out with the US site's blocks: the
 * photo hero, the three methods as photo tiles, the statement, the training
 * and consulting cards over a photo band, a photo band and the clients.
 * The text is the page's Markdown (`lang` marks it, Spanish on an English
 * page until its translation exists): its two lines, the three `###`
 * methods, then a `##` per card. The labels are messages.
 */
export function HomePage({
  data,
  hero,
}: Readonly<{ data: LoadedPage; hero: HeroPhoto }>) {
  const { page, testimonials } = data;
  const lang = HTML_LANG[page.locale];
  const { intro, sections: services } = outline(page.blocks);
  const { lead, sections: methods } = splitSections(intro, 3);
  const [tagline, statement] = paragraphs(lead);
  const cards = services.flatMap(
    (section) => serviceCard(section, page.locale) ?? []
  );
  return (
    <>
      <PhotoHero
        image={{
          alt: m.home_hero_alt(),
          phone: hero.phone,
          source: hero.wide,
        }}
        subtitle={<span lang={lang}>{page.title}</span>}
        tagline={tagline ? <span lang={lang}>{plainText(tagline)}</span> : null}
        title={m.home_hero_title()}
      />
      {methods.length > 0 ? (
        <MethodTiles lang={lang} methods={methods} />
      ) : null}
      {statement ? (
        <Band className="py-16 md:py-24">
          <p
            className="font-statement text-statement max-w-4xl text-balance"
            lang={lang}
          >
            <Suspense fallback={null}>
              <Inlines nodes={statement} />
            </Suspense>
          </p>
        </Band>
      ) : null}
      {cards.length > 0 ? (
        // Below the fold on a phone: laid out, and its photo fetched, only
        // as the visitor nears it. No paint is clipped: the cards' shadow
        // falls below and beside them, inside the section.
        <div
          className="[contain-intrinsic-size:auto_40rem] [content-visibility:auto]"
          lang={lang}
        >
          <OverlapCards cards={cards} image={servicios} />
        </div>
      ) : null}
      {/* Far below the fold: laid out, and its photo fetched, only as the
          visitor nears it, never in the race with the hero. The photo
          alone: MX has no line for this band (brief 10 S2). */}
      <Band
        className="[contain-intrinsic-size:auto_16rem] [content-visibility:auto]"
        image={metodologias}
        overlay={false}
        variant="photo"
      />
      {/* Far below the fold too: its thirteen logos are laid out, and
          fetched, only as the visitor nears them. */}
      <div className="[contain-intrinsic-size:auto_30rem] [content-visibility:auto]">
        <Suspense fallback={null}>
          <ClientLogoBand />
        </Suspense>
      </div>
      {testimonials.length > 0 ? (
        <Container className="pb-16">
          <Suspense fallback={null}>
            <Testimonials items={testimonials} limit={3} more />
          </Suspense>
        </Container>
      ) : null}
    </>
  );
}

/**
 * The three methods, each a photo with its title and line on a panel, with
 * no heading over them, as on the MX site. The text is the page's; the
 * photos' alt text is the UI's language.
 */
function MethodTiles({
  lang,
  methods,
}: Readonly<{ lang: string; methods: Section[] }>) {
  return (
    <div className="pt-10">
      <Container>
        {/* Three across from 1024 px: at 768 px each would be 224 px, its
            panel burying the photo. Below, one column of 448 px tiles. */}
        <ul className="mx-auto grid max-w-md gap-6 lg:max-w-none lg:grid-cols-3">
          {methods.flatMap((part, index) => {
            const photo = TILE_PHOTOS[index];
            const [body] = paragraphs(part.blocks);
            return photo && body ? (
              <li key={part.heading.id}>
                <PhotoTile
                  body={plainText(body)}
                  // Right under the hero: the first is above the fold at 390,
                  // all three at 1440; the others lazy-load as they near.
                  eager={index === 0}
                  image={{ alt: photo.alt(), source: photo.source }}
                  lang={lang}
                  title={part.heading.text}
                />
              </li>
            ) : (
              []
            );
          })}
        </ul>
      </Container>
    </div>
  );
}
