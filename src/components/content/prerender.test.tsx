import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { LoadedPage } from "@/content/page-data";
import { readContent } from "@/content/read-content";
import type { Testimonial } from "@/content/schema";
import type { HeroPhoto } from "@/lib/hero-photo";
import { ChooseProgramPage } from "./choose-program-page";
import { HomePage } from "./home-page";
import { QuienesSomosPage } from "./quienes-somos-page";
import { TrainingPage } from "./training-page";

// The blocks a page loads lazily in the browser (createIsomorphicFn) render
// in place on the server, so the prerendered HTML holds them inside <main>
// with no boundary for a script to move. The Sheet has no approved
// testimonial yet, so e2e/page-layouts.spec.ts cannot see the home's and
// /quienes-somos's: here a made-up row goes through the same render the
// build uses. The training pages' parts below the fold
// (lazy-training-blocks.tsx) the same way.

/** React's marks of a boundary streamed out of order (page-layouts.spec.ts). */
const OUT_OF_ORDER = /<!--\$[?!]-->|\$R[CX]\(/u;

const testimonial: Testimonial = {
  name: "Ana María López",
  role: "Gerente de calidad",
  company: "Empresa Ejemplo",
  text: "El proyecto nos ahorró meses.",
  photo: null,
};

const PICTURE = {
  sources: { avif: "/assets/heroe.avif 390w" },
  img: { src: "/assets/heroe.webp", w: 390, h: 260 },
};
const HERO: HeroPhoto = { phone: PICTURE, wide: PICTURE };

function pageWithTestimonial(id: string): LoadedPage {
  const content = readContent();
  const page = content.pages.find((p) => p.id === id && p.locale === "es");
  if (!page) {
    throw new Error(`content/es/${id}.md is missing`);
  }
  return {
    page,
    programs: content.programs,
    cohorts: [],
    matrix: content.matrix,
    stats: content.stats[id] ?? [],
    testimonials: [testimonial],
    trail: [],
  };
}

/**
 * As the build prerenders: the stream read as it comes, so a block that
 * suspends goes out after the shell, behind a script, as it would there
 * (waiting for `allReady` first would let React place it in order).
 */
async function prerender(node: ReactNode): Promise<string> {
  const root = createRootRoute({ component: () => node });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  const stream = await renderToReadableStream(
    <RouterProvider router={router} />,
    // renderRouterToStream's setting: no boundary moves for its size.
    { progressiveChunkSize: Number.POSITIVE_INFINITY }
  );
  return await new Response(stream).text();
}

describe("a page's lazy blocks, prerendered", () => {
  it.each([
    ["/entrenamiento", "entrenamiento", TrainingPage],
    [
      "/entrenamiento/que-programa-elegir",
      "que-programa-elegir",
      ChooseProgramPage,
    ],
  ])("%s holds its program table in place", async (_path, id, Page) => {
    const html = await prerender(
      <Page data={pageWithTestimonial(id)} hero={HERO} />
    );
    expect(html).toContain("Programas: fases que cubre cada certificación");
    expect(html).not.toMatch(OUT_OF_ORDER);
  });

  it.each([
    ["/quienes-somos", "quienes-somos", QuienesSomosPage],
    ["/", "inicio", HomePage],
  ])("%s holds its testimonials in place", async (_path, id, Page) => {
    const html = await prerender(
      <Page data={pageWithTestimonial(id)} hero={HERO} />
    );
    expect(html).toContain(testimonial.text);
    expect(html).not.toMatch(OUT_OF_ORDER);
  });
});
