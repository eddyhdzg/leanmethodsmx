import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ChooseProgramPage } from "@/components/content/choose-program-page";
import { ConsultoriaPage } from "@/components/content/consultoria-page";
import { ContactPage } from "@/components/content/contact-page";
import { HomePage } from "@/components/content/home-page";
import { PlanningPage } from "@/components/content/planning-page";
import { ProgramPage } from "@/components/content/program-page";
import { QuienesSomosPage } from "@/components/content/quienes-somos-page";
import { TrainingPage } from "@/components/content/training-page";
import type { LoadedPage } from "@/content/page-data";
import type { HeroPhoto } from "@/lib/hero-photo";
import { readContent } from "./read-content";
import { FixSetSchema } from "./schema";

// Brief 09 §5.1 and brief 10 §3, on the 13 live MX pages: every line of the
// MX page (a frozen copy of leanmethods.com.mx, test/fixtures/mx-copy/; its
// WordPress "Last modified" matched the live page's on 30 Nov 2026) is on
// the page that replaced it, as the prerender writes it, word for word.
// The only differences allowed: an error fix (fixes.json,
// planeacion-b.json), case (MX caps are a CSS style here) and spacing or a
// final stop; lines left out on purpose are in allowlist.json, each with
// its reason. A new paraphrase fails, naming its line.

const FIXTURES = join(process.cwd(), "test/fixtures/mx-copy");
const fixture = (name: string) =>
  readFileSync(join(FIXTURES, name), "utf8").replaceAll("\r\n", "\n");

const FixesSchema = z.array(
  z.strictObject({
    id: z.string(),
    /** Only on this MX page (a fixture's file name); every page without. */
    page: z.string().optional(),
    mx: z.string().min(1),
    fixed: z.string(),
    times: z.number().optional(),
  })
);
const AllowlistSchema = z.array(
  z.strictObject({ page: z.string(), line: z.string(), why: z.string() })
);
/** The live MX pages, and the pages that replaced each. */
const PAGES: Record<string, string[]> = {
  "home.md": ["inicio"],
  "entrenamiento.md": ["entrenamiento"],
  "que-programa-elegir.md": ["que-programa-elegir"],
  "champion-detalle.md": ["champion"],
  "yellow-belt-detalle.md": ["yellow-belt"],
  "green-belt-detalle.md": ["green-belt"],
  "black-belt-detalle.md": ["black-belt"],
  "master-black-belt-detalle.md": ["master-black-belt"],
  "que-programa-elegir--upgrade.md": ["upgrade-black-belt"],
  "planeacion-estrategica-2.md": ["consultoria", "planeacion-estrategica"],
  "quienes-somos.md": ["quienes-somos"],
  // Its letter is a section of /quienes-somos (src/lib/redirects.ts).
  "mensaje-del-director.md": ["quienes-somos"],
  "contacto-2.md": ["contacto"],
};

/**
 * content/fixes/*.json's corrections, while enabled: a held fix the owner
 * turns on is an error fix too, on the MX pages its page replaced.
 */
function heldFixes() {
  const dir = join(process.cwd(), "content/fixes");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) =>
      FixSetSchema.parse(JSON.parse(readFileSync(join(dir, name), "utf8")))
    )
    .filter((set) => set.enabled)
    .flatMap((set) =>
      Object.entries(PAGES)
        .filter(([, ids]) => ids.includes(set.page))
        .flatMap(([page]) => set.fixes.map((fix) => ({ ...fix, page })))
    );
}

const FIXES = [
  ...FixesSchema.parse(JSON.parse(fixture("fixes.json"))),
  ...FixesSchema.parse(JSON.parse(fixture("planeacion-b.json"))),
  ...heldFixes(),
];
const ALLOWED = AllowlistSchema.parse(JSON.parse(fixture("allowlist.json")));

const HEADING = /^#{1,6}\s+/u;
const BULLET = /^-\s+/u;
const LINK = /\[(?<label>[^\]]*)\]\([^)]*\)/gu;
/** The same links, without their labels: what splits a line into runs. */
const LINK_SPLIT = /\[[^\]]*\]\([^)]*\)/u;
const SHORTCODE = /\[\/?[a-z]+[^\]]*\]/giu;
const SPACE = /\s+/gu;
const SPACE_BEFORE = /\s+(?=[.,;:!?)…])/gu;
/** Word's private-use bullets, pasted into WordPress (U+F0B7). */
const PRIVATE_USE = /[\uE000-\uF8FF]/gu;
const SPACE_AFTER = /(?<=[(¿¡])\s+/gu;
const END_STOP = /[.,;:]+$/u;
const TAG = /<[^>]*>/gu;
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
  "&nbsp;": " ",
};
const ENTITY = /&(?:amp|lt|gt|quot|#x27|#39|nbsp);/gu;
/** Junk the WordPress export carries: back links, a popup's close. */
const JUNK = new Set(["regresar", "close"]);
const CLOSE_MARK = /×/gu;

/** Case, quotes, spacing and a final stop aside, the words. */
function norm(text: string): string {
  return text
    .normalize("NFC")
    .replace(PRIVATE_USE, "")
    .toLowerCase()
    .replace(/[‘’′]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replace(SPACE, " ")
    .replace(SPACE_BEFORE, "")
    .replace(SPACE_AFTER, "")
    .trim()
    .replace(END_STOP, "");
}

/**
 * A WordPress line's words: each link's label apart, and the text around
 * the links in runs, as a link inside a sentence splits it ("… GROUP (
 * [www.leanmethods.com](…) ) (antes BMGI) …"). Shortcodes dropped.
 */
function lineTexts(line: string): string[] {
  const text = line
    .replace(HEADING, "")
    .replace(BULLET, "")
    .replace(CLOSE_MARK, "");
  const labels = [...text.matchAll(LINK)].map((m) => m.groups?.label ?? "");
  // Links first: a link's [label] reads as a shortcode too.
  const runs = text.split(LINK_SPLIT).map((run) => run.replace(SHORTCODE, " "));
  return [...labels, ...runs].map((t) => t.trim()).filter(Boolean);
}

/** The MX page's lines: headings, paragraphs, list items, link labels. */
function mxLines(name: string): string[] {
  const copy = fixture(name).split("## Page copy")[1] ?? "";
  return copy
    .split("\n")
    .filter((line) => line.trim() !== "" && line.trim() !== "-")
    .flatMap(lineTexts)
    .filter((text) => !JUNK.has(norm(text)));
}

/**
 * An MX line, normalized, as the site corrects it (fixes.json,
 * planeacion-b.json): each fix matches case and spacing aside too.
 */
function fixed(line: string, page: string): string {
  return FIXES.filter((fix) => !fix.page || fix.page === page).reduce(
    (text, fix) => text.replaceAll(norm(fix.mx), norm(fix.fixed)),
    norm(line)
  );
}

const content = readContent();
const PICTURE = {
  sources: { avif: "/assets/heroe.avif 390w" },
  img: { src: "/assets/heroe.webp", w: 390, h: 260 },
};
const HERO: HeroPhoto = { phone: PICTURE, wide: PICTURE };

/** A page's data as the server gives it: no upcoming cohort today. */
function dataFor(id: string): LoadedPage {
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
    testimonials: content.testimonials,
    trail: [],
  };
}

/** Each page id's component, as its route renders it. */
const VIEWS: Record<string, (data: LoadedPage) => ReactNode> = {
  inicio: (data) => <HomePage data={data} hero={HERO} />,
  entrenamiento: (data) => <TrainingPage data={data} hero={HERO} />,
  "que-programa-elegir": (data) => (
    <ChooseProgramPage data={data} hero={HERO} />
  ),
  champion: (data) => <ProgramPage data={data} hero={HERO} slug="champion" />,
  "yellow-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="yellow-belt" />
  ),
  "green-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="green-belt" />
  ),
  "black-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="black-belt" />
  ),
  "upgrade-black-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="upgrade-black-belt" />
  ),
  "master-black-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="master-black-belt" />
  ),
  consultoria: (data) => <ConsultoriaPage data={data} hero={HERO} />,
  "planeacion-estrategica": (data) => <PlanningPage data={data} hero={HERO} />,
  "quienes-somos": (data) => <QuienesSomosPage data={data} hero={HERO} />,
  contacto: (data) => <ContactPage data={data} hero={HERO} />,
};

/**
 * The page's text as the prerender writes it, tags out: streamed to the
 * end, so a block the browser loads lazily (the home's statement) is in it.
 */
async function renderedText(id: string): Promise<string> {
  const view = VIEWS[id];
  if (!view) {
    throw new Error(`no view for ${id}`);
  }
  const page = view(dataFor(id));
  const root = createRootRoute({ component: () => page });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  const stream = await renderToReadableStream(
    <RouterProvider router={router} />
  );
  await stream.allReady;
  const html = await new Response(stream).text();
  return html
    .replace(TAG, " ")
    .replace(ENTITY, (entity) => ENTITIES[entity] ?? entity);
}

async function pageText(ids: string[]): Promise<string> {
  const texts = await Promise.all(ids.map((id) => renderedText(id)));
  return norm(texts.join(" "));
}

describe("the MX copy, word for word (test/fixtures/mx-copy)", () => {
  it.each(Object.entries(PAGES))("%s", async (name, ids) => {
    const text = await pageText(ids);
    const allowed = new Set(
      ALLOWED.filter((entry) => entry.page === name).map((e) => norm(e.line))
    );
    const missing = mxLines(name).filter(
      (line) => !(allowed.has(norm(line)) || text.includes(fixed(line, name)))
    );
    expect(missing).toEqual([]);
  });

  // Brief 10: lines the rebuild had written that MX never had (H2, H3, S2,
  // S4b), and C2's paragraph, which MX prints once, on /consultoria.
  it.each([
    [
      "inicio",
      [
        "Nuestras metodologías",
        "Metodologías que funcionan",
        "Consulte nuestros entrenamientos y certificaciones",
        "Conozca nuestras soluciones de consultoría para su empresa",
      ],
    ],
    [
      "contacto",
      ["¿Listo para ver lo que es posible?", "Nos encantará saber de ti"],
    ],
    [
      "planeacion-estrategica",
      ["Por ejemplo, podemos ayudarle con la Planificación Estratégica"],
    ],
  ])("%s holds none of the lines MX lacks", async (id, lines) => {
    const text = await pageText([id]);
    expect(lines.filter((line) => text.includes(norm(line)))).toEqual([]);
  });

  it("allows only lines the MX pages hold", () => {
    const stale = ALLOWED.filter(
      (entry) => !mxLines(entry.page).map(norm).includes(norm(entry.line))
    );
    expect(stale).toEqual([]);
  });

  it("fixes only text the MX pages hold", () => {
    const all = norm(Object.keys(PAGES).map(fixture).join(" "));
    const stale = FIXES.filter((fix) => !all.includes(norm(fix.mx)));
    expect(stale.map((fix) => fix.id)).toEqual([]);
  });
});
