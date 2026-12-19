import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import { beforeAll, describe, expect, it } from "vitest";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { PreFooter } from "@/components/layout/pre-footer";
import type { LoadedPage } from "@/content/page-data";
import { readContent } from "@/content/read-content";
import type { Cohort, Testimonial } from "@/content/schema";
import type { PublicContact } from "@/lib/contact";
import type { HeroPhoto } from "@/lib/hero-photo";
import { m } from "@/paraglide/messages.js";
import { CalendarPage } from "./calendar-page";
import { ChooseProgramPage } from "./choose-program-page";
import { ConsultoriaPage } from "./consultoria-page";
import { ContactPage } from "./contact-page";
import { ContentPage } from "./content-page";
import { HomePage } from "./home-page";
import { PlanningPage } from "./planning-page";
import { ProgramPage } from "./program-page";
import { QuienesSomosPage } from "./quienes-somos-page";
import { TrainingPage } from "./training-page";

// The axe rules a page's markup decides on its own, on every page the build
// prerenders, in `pnpm test`: e2e/a11y.spec.ts runs axe itself, light and
// dark, but only in CI's Playwright jobs. Each page renders as
// prerender.test.tsx renders one, in the site's shell, at its own path, with
// a made-up testimonial and an upcoming Green Belt date, so the blocks only
// Sheet rows bring are drawn too. What needs CSS (contrast, a name that a
// breakpoint hides) stays axe's.
//
// Spanish only: the unit tests compile Paraglide with English off, so a page
// given its English text still renders the English-off language switch and
// Spanish links, never an English page as it ships (a11y.spec.ts scans
// those, with FEATURE_EN on).

const content = readContent();

/** prerender.test.tsx's row: the Sheet has no approved testimonial yet. */
const testimonial: Testimonial = {
  name: "Ana María López",
  role: "Gerente de calidad",
  company: "Empresa Ejemplo",
  text: "El proyecto nos ahorró meses.",
  photo: null,
};

/** A date to come, so Green Belt and the calendar draw a date's tile. */
const cohort: Cohort = {
  program: "green-belt",
  start: "2027-01-15",
  end: "2027-05-14",
  city: null,
  modality: "online",
  hours: null,
  format: null,
  status: "abierta",
};

const PICTURE = {
  sources: { avif: "/assets/heroe.avif 390w" },
  img: { src: "/assets/heroe.webp", w: 390, h: 260 },
};
const HERO: HeroPhoto = { phone: PICTURE, wide: PICTURE };

/** An example PUBLIC_CONTACT (the unit tests have none), for the footer. */
const CONTACT: PublicContact = {
  email: "contacto@example.com",
  phone: "+52 81 0000 0000",
  address: ["Calle Ejemplo 100", "Monterrey, NL 64000", "México"],
};

/** Each page id's component, as its route renders it. */
const VIEWS: Record<string, (data: LoadedPage) => ReactNode> = {
  inicio: (data) => <HomePage data={data} hero={HERO} />,
  consultoria: (data) => <ConsultoriaPage data={data} hero={HERO} />,
  "planeacion-estrategica": (data) => <PlanningPage data={data} hero={HERO} />,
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
  "master-black-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="master-black-belt" />
  ),
  "upgrade-black-belt": (data) => (
    <ProgramPage data={data} hero={HERO} slug="upgrade-black-belt" />
  ),
  calendario: (data) => <CalendarPage data={data} hero={HERO} />,
  "quienes-somos": (data) => <QuienesSomosPage data={data} hero={HERO} />,
  contacto: (data) => <ContactPage data={data} hero={HERO} />,
  "aviso-de-privacidad": (data) => <ContentPage data={data} />,
};

/** A page's data as its route gets it, every list filled. */
function dataFor(id: string): LoadedPage {
  const page = content.pages.find((p) => p.id === id && p.locale === "es");
  if (!page) {
    throw new Error(`content/es/${id}.md is missing`);
  }
  return {
    page,
    programs: content.programs,
    cohorts: [cohort],
    matrix: content.matrix,
    stats: content.stats[id] ?? [],
    testimonials: [testimonial],
    trail: [],
  };
}

/**
 * __root.tsx's SiteShell, which the unit tests cannot load (its module
 * reads __CF_WEB_ANALYTICS_TOKEN__, a build define vitest leaves unset):
 * the skip link, the header, the page and the call to action in <main>,
 * and the footer.
 */
function SiteShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <a href="#contenido">{m.skip_to_content()}</a>
      <Header />
      <main id="contenido" tabIndex={-1}>
        {children}
        <PreFooter />
      </main>
      <Footer contact={CONTACT} />
    </>
  );
}

/**
 * `page` in the shell at `path`, every page a route, so the nav marks the
 * current one and the call to action leaves /contacto; streamed as
 * prerender.test.tsx streams it.
 */
async function prerender(path: string, page: ReactNode): Promise<string> {
  const node = <SiteShell>{page}</SiteShell>;
  const root = createRootRoute({ component: () => node });
  const router = createRouter({
    routeTree: root.addChildren(
      content.sources.pages.map((p) =>
        createRoute({ getParentRoute: () => root, path: p.path })
      )
    ),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  const stream = await renderToReadableStream(
    <RouterProvider router={router} />,
    { progressiveChunkSize: Number.POSITIVE_INFINITY }
  );
  return await new Response(stream).text();
}

// React's server markup reads without a DOM: it quotes every attribute,
// escapes each `<` and `>` it writes in text or a value, leaves void tags
// open and closes empty SVG ones with `/>`. Comments (Suspense marks) drop.

interface Tag {
  attributes: Map<string, string>;
  children: (Tag | TextRun)[];
  kind: "tag";
  name: string;
  parent: Tag | null;
}

interface TextRun {
  kind: "text";
  value: string;
}

interface Page {
  /** Each id's first element. */
  ids: Map<string, Tag>;
  path: string;
  /** Every element, in document order. */
  tags: Tag[];
}

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);
/** A comment, a tag (an end tag, or a start tag that may close itself) or text. */
const TOKEN =
  /<!--.*?-->|<(?<end>\/?)(?<name>[a-zA-Z][\w:-]*)(?<attributes>[^>]*?)(?<selfClosed>\/?)>|(?<text>[^<]+)/gsu;
const ATTRIBUTE = /(?<name>[^\s=/]+)(?:="(?<value>[^"]*)")?/gu;
const SPACE = /\s+/u;
const SPACE_RUNS = /\s+/gu;
const HEADING_TAG = /^h(?<level>[1-6])$/u;
const NO_OPENER = /\bno(?:opener|referrer)\b/u;

function attributesOf(source: string): Map<string, string> {
  return new Map(
    [...source.matchAll(ATTRIBUTE)].map(({ groups }): [string, string] => [
      (groups?.name ?? "").toLowerCase(),
      groups?.value ?? "",
    ])
  );
}

/** The tag an end tag closes, whose parent is then the open tag. */
function closing(open: Tag, name: string): Tag {
  for (let tag: Tag | null = open; tag; tag = tag.parent) {
    if (tag.name === name && tag.parent) {
      return tag.parent;
    }
  }
  throw new Error(`</${name}> closes no open <${name}>`);
}

/** A token added under `open`: returns the tag open after it. */
function read(open: Tag, token: Record<string, string | undefined>): Tag {
  const { attributes, end, selfClosed, text } = token;
  const name = token.name?.toLowerCase();
  if (text !== undefined) {
    open.children.push({ kind: "text", value: text });
    return open;
  }
  if (!name) {
    return open;
  }
  if (end) {
    return closing(open, name);
  }
  const tag: Tag = {
    attributes: attributesOf(attributes ?? ""),
    children: [],
    kind: "tag",
    name,
    parent: open,
  };
  open.children.push(tag);
  return VOID_TAGS.has(name) || selfClosed ? open : tag;
}

/** The markup as a tree. Throws on an end tag with no start, or a tag left open. */
function parse(html: string): Tag {
  const root: Tag = {
    attributes: new Map(),
    children: [],
    kind: "tag",
    name: "#document",
    parent: null,
  };
  let open = root;
  for (const { groups } of html.matchAll(TOKEN)) {
    open = read(open, groups ?? {});
  }
  if (open !== root) {
    throw new Error(`<${open.name}> is never closed`);
  }
  return root;
}

function tagsIn(root: Tag): Tag[] {
  return root.children.flatMap((child) =>
    child.kind === "tag" ? [child, ...tagsIn(child)] : []
  );
}

function load(path: string, html: string): Page {
  const tags = tagsIn(parse(html));
  const ids = new Map<string, Tag>();
  for (const tag of tags) {
    const id = tag.attributes.get("id");
    if (id !== undefined && !ids.has(id)) {
      ids.set(id, tag);
    }
  }
  return { ids, path, tags };
}

/** `tag` and every tag around it, innermost first. */
function lineage(tag: Tag): Tag[] {
  return tag.parent ? [tag, ...lineage(tag.parent)] : [tag];
}

/** Never in the accessibility tree (noscript's content, with JavaScript on). */
const UNRENDERED = new Set(["noscript", "script", "style", "template"]);

/** Out of the accessibility tree, with all it holds. */
function hides(tag: Tag): boolean {
  return (
    tag.attributes.get("aria-hidden") === "true" ||
    tag.attributes.has("hidden") ||
    UNRENDERED.has(tag.name)
  );
}

function exposed(tag: Tag): boolean {
  return !lineage(tag).some(hides);
}

function squeeze(text: string): string {
  return text.replace(SPACE_RUNS, " ").trim();
}

/** The words inside `tag` as a screen reader reads them: hidden parts out. */
function textOf(tag: Tag, ids: Map<string, Tag>, follow: boolean): string {
  return tag.children
    .map((child) =>
      child.kind === "text" ? child.value : nameOf(child, ids, follow)
    )
    .join("");
}

/**
 * The name ARIA gives: the text aria-labelledby points to, else
 * aria-label. Inside such a reference (`follow` false) no other is followed.
 */
function ariaName(tag: Tag, ids: Map<string, Tag>, follow: boolean): string {
  const references = follow ? tag.attributes.get("aria-labelledby") : "";
  const referenced = (references ?? "").split(SPACE).map((id) => {
    const target = ids.get(id);
    return target ? textOf(target, ids, false) : "";
  });
  return (
    squeeze(referenced.join(" ")) ||
    squeeze(tag.attributes.get("aria-label") ?? "")
  );
}

function isTitle(child: Tag | TextRun): child is Tag {
  return child.kind === "tag" && child.name === "title";
}

/**
 * An element's accessible name, as far as markup decides it (accname 1.2):
 * the ARIA one, else an image's alt, an SVG's <title>, its words, its
 * title attribute.
 */
function nameOf(tag: Tag, ids: Map<string, Tag>, follow = true): string {
  if (hides(tag)) {
    return "";
  }
  const aria = ariaName(tag, ids, follow);
  if (aria) {
    return aria;
  }
  if (tag.name === "img") {
    return squeeze(tag.attributes.get("alt") ?? "");
  }
  const title = tag.name === "svg" ? tag.children.find(isTitle) : undefined;
  const text = squeeze(textOf(title ?? tag, ids, follow));
  return text || squeeze(tag.attributes.get("title") ?? "");
}

/** The attributes that tell an element apart in a failure message. */
const SHOWN = ["id", "href", "src", "name", "for", "type", "role"];

function show(tag: Tag): string {
  const attributes = SHOWN.flatMap((name) => {
    const value = tag.attributes.get(name);
    return value === undefined ? [] : [` ${name}="${value}"`];
  });
  return `<${tag.name}${attributes.join("")}>`;
}

function levelOf(tag: Tag): number | null {
  const level =
    HEADING_TAG.exec(tag.name)?.groups?.level ??
    (tag.attributes.get("role") === "heading"
      ? (tag.attributes.get("aria-level") ?? "2")
      : null);
  return level === null ? null : Number(level);
}

/**
 * page-has-heading-one and heading-order: one h1, which opens the outline,
 * and no heading more than a level under the one before it.
 */
function headingProblems({ ids, tags }: Page): string[] {
  const headings = tags.filter(exposed).flatMap((tag) => {
    const level = levelOf(tag);
    return level === null
      ? []
      : [{ level, text: squeeze(textOf(tag, ids, true)) }];
  });
  const h1s = headings.filter(({ level }) => level === 1).length;
  const problems = h1s === 1 ? [] : [`${h1s} h1 elements, not one`];
  let above = 0;
  for (const { level, text } of headings) {
    const after = above === 0 ? "no heading" : `an h${above}`;
    if (level > above + 1) {
      problems.push(`h${level} "${text}" comes after ${after}`);
    }
    above = level;
  }
  return problems;
}

/**
 * image-alt and role-img-alt: every <img> has an alt (empty when it only
 * decorates), and every graphic marked role="img" has a name.
 */
function imageProblems({ ids, tags }: Page): string[] {
  return tags.flatMap((tag) => {
    if (tag.name === "img" && !tag.attributes.has("alt")) {
      return [`${show(tag)} has no alt`];
    }
    const graphic = tag.attributes.get("role") === "img" && exposed(tag);
    return graphic && !nameOf(tag, ids) ? [`${show(tag)} has no name`] : [];
  });
}

/** A link or a button: what a screen reader lists by name. */
function isControl(tag: Tag): boolean {
  return (
    tag.name === "button" || (tag.name === "a" && tag.attributes.has("href"))
  );
}

/**
 * link-name and button-name: every link and button says where it goes or
 * what it does. A link that opens a new tab has rel="noopener" (or
 * noreferrer, which implies it), so the page it opens cannot reach back.
 */
function linkProblems({ ids, tags }: Page): string[] {
  return tags.flatMap((tag) => {
    const unnamed = isControl(tag) && exposed(tag) && !nameOf(tag, ids);
    const problems = unnamed ? [`${show(tag)} has no name`] : [];
    const rel = tag.attributes.get("rel") ?? "";
    if (tag.attributes.get("target") === "_blank" && !NO_OPENER.test(rel)) {
      problems.push(`${show(tag)} opens a new tab without rel="noopener"`);
    }
    return problems;
  });
}

const FIELDS = new Set(["input", "select", "textarea"]);
/** Inputs no label names: hidden ones, and buttons, named by their value. */
const UNLABELED_INPUTS = new Set([
  "button",
  "hidden",
  "image",
  "reset",
  "submit",
]);

/** The words of each <label> that points to `field` or holds it. */
function labelOf(field: Tag, { ids, tags }: Page): string {
  const id = field.attributes.get("id");
  const labels = [
    ...tags.filter(
      (tag) =>
        tag.name === "label" &&
        id !== undefined &&
        tag.attributes.get("for") === id
    ),
    ...lineage(field).filter((tag) => tag.name === "label"),
  ];
  return squeeze(labels.map((label) => textOf(label, ids, true)).join(" "));
}

/**
 * label: every field a visitor fills in is named, by a <label> that points
 * to it or holds it, by aria-label or by aria-labelledby.
 */
function fieldProblems(page: Page): string[] {
  return page.tags
    .filter(
      (tag) =>
        FIELDS.has(tag.name) &&
        !UNLABELED_INPUTS.has(tag.attributes.get("type") ?? "")
    )
    .filter(
      (field) => !(ariaName(field, page.ids, true) || labelOf(field, page))
    )
    .map((field) => `${show(field)} has no label`);
}

/** The attributes that point to other elements by id. */
const REFERENCES = ["aria-describedby", "aria-labelledby", "for"];

function targetsOf(tag: Tag): string[] {
  const href = tag.attributes.get("href") ?? "";
  const anchor = href.length > 1 && href.startsWith("#") ? [href.slice(1)] : [];
  return [
    ...REFERENCES.flatMap((name) =>
      (tag.attributes.get(name) ?? "").split(SPACE).filter(Boolean)
    ),
    ...anchor,
  ];
}

/**
 * duplicate-id and the references axe follows: each id used once, and
 * every id an aria-labelledby, aria-describedby, <label for> or `#` link
 * points to (the skip link's, a section's, the footer logo's <use>) is on
 * the page.
 */
function idProblems({ ids, tags }: Page): string[] {
  const counts = new Map<string, number>();
  for (const tag of tags) {
    const id = tag.attributes.get("id");
    if (id !== undefined) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const repeated = [...counts]
    .filter(([, count]) => count > 1)
    .map(([id, count]) => `id "${id}" appears ${count} times`);
  const missing = tags.flatMap((tag) =>
    targetsOf(tag)
      .filter((target) => !ids.has(target))
      .map((target) => `${show(tag)} points to #${target}, not on the page`)
  );
  return [...repeated, ...missing];
}

const FOCUSABLE = new Set(["button", "input", "select", "textarea"]);

/** Whether Tab stops on `tag`, as its markup says. */
function tabbable(tag: Tag): boolean {
  const tabIndex = tag.attributes.get("tabindex");
  if (tabIndex !== undefined) {
    return Number(tabIndex) >= 0;
  }
  if (tag.name === "a") {
    return tag.attributes.has("href");
  }
  return (
    FOCUSABLE.has(tag.name) &&
    !tag.attributes.has("disabled") &&
    tag.attributes.get("type") !== "hidden"
  );
}

/**
 * tabindex and aria-hidden-focus: no positive tabindex reorders the
 * keyboard's path, and nothing under aria-hidden="true" (where the lead
 * form's honeypot sits, out of the tab order) is a Tab stop a screen
 * reader cannot announce.
 */
function focusProblems({ tags }: Page): string[] {
  return tags.flatMap((tag) => {
    const tabIndex = Number(tag.attributes.get("tabindex"));
    const problems =
      tabIndex > 0 ? [`${show(tag)} has tabindex ${tabIndex}`] : [];
    const muted = lineage(tag).some(
      (around) => around.attributes.get("aria-hidden") === "true"
    );
    if (muted && tabbable(tag)) {
      problems.push(`${show(tag)} takes focus under aria-hidden`);
    }
    return problems;
  });
}

/** What each list may hold, beside script-supporting tags. */
const LIST_ITEMS = new Map([
  ["dl", new Set(["dd", "div", "dt", "script", "template"])],
  ["ol", new Set(["li", "script", "template"])],
  ["ul", new Set(["li", "script", "template"])],
]);
const ITEM_LISTS = new Set(["menu", "ol", "ul"]);

function listProblems(tag: Tag): string[] {
  const allowed = LIST_ITEMS.get(tag.name);
  const strays = tag.children.flatMap((child) =>
    allowed && child.kind === "tag" && !allowed.has(child.name)
      ? [`<${tag.name}> holds a <${child.name}>`]
      : []
  );
  const parent = tag.parent?.name ?? "";
  if (tag.name === "li" && !ITEM_LISTS.has(parent)) {
    strays.push(`<li> sits in a <${parent}>, not a list`);
  }
  // A <dt> or <dd> sits in its <dl>, or in a <div> the <dl> holds.
  const list = parent === "div" ? tag.parent?.parent?.name : parent;
  if ((tag.name === "dt" || tag.name === "dd") && list !== "dl") {
    strays.push(`<${tag.name}> sits outside a <dl>`);
  }
  return strays;
}

/** A link or a control: what a keyboard reaches. */
function interactive(tag: Tag): boolean {
  return (
    isControl(tag) ||
    (FIELDS.has(tag.name) && tag.attributes.get("type") !== "hidden")
  );
}

/**
 * list, listitem, definition-list, dlitem and nested-interactive: lists
 * hold only their items, items sit only in their lists, and no link or
 * control sits inside another, where assistive tech loses it. And one
 * <main>, the shell's: no page brings its own.
 */
function structureProblems({ tags }: Page): string[] {
  const mains = tags.filter((tag) => tag.name === "main").length;
  const nested = tags.flatMap((tag) => {
    const outer = interactive(tag)
      ? lineage(tag).slice(1).find(interactive)
      : undefined;
    return outer ? [`${show(tag)} sits inside ${show(outer)}`] : [];
  });
  return [
    ...(mains === 1 ? [] : [`${mains} <main> elements, not one`]),
    ...tags.flatMap(listProblems),
    ...nested,
  ];
}

describe("every page, as the build prerenders it", () => {
  let pages: Page[] = [];

  beforeAll(async () => {
    pages = await Promise.all(
      content.sources.pages.map(async ({ id, path }) => {
        const view = VIEWS[id];
        if (!view) {
          throw new Error(`no view for ${id}: add it as its route renders it`);
        }
        return load(path, await prerender(path, view(dataFor(id))));
      })
    );
  });

  /** What `check` finds on every page, each problem after the page's path. */
  function problemsOf(check: (page: Page) => string[]): string[] {
    return pages.flatMap((page) =>
      check(page).map((problem) => `${page.path}: ${problem}`)
    );
  }

  it("opens with its one h1, and no heading skips a level going down", () => {
    expect(problemsOf(headingProblems)).toEqual([]);
  });

  it("gives every image an alt, and every graphic marked as one a name", () => {
    expect(problemsOf(imageProblems)).toEqual([]);
  });

  it("names every link and button, and opens no tab without noopener", () => {
    expect(problemsOf(linkProblems)).toEqual([]);
  });

  it("labels every form field", () => {
    expect(problemsOf(fieldProblems)).toEqual([]);
  });

  it("uses each id once, and every id it points to is there", () => {
    expect(problemsOf(idProblems)).toEqual([]);
  });

  it("keeps the tab order as written, with nothing focusable under aria-hidden", () => {
    expect(problemsOf(focusProblems)).toEqual([]);
  });

  it("nests lists and controls as their roles allow, in one main", () => {
    expect(problemsOf(structureProblems)).toEqual([]);
  });
});

describe("the checks", () => {
  // A page that breaks each rule once: a check that stopped seeing its
  // problem would pass every page above without a word.
  it("each find the problem they look for", () => {
    const broken = load(
      "/roto",
      [
        '<a href="#falta">Saltar al contenido</a><main>',
        '<h2 id="doble">Antes</h2><h1>Uno</h1><h4>Salto</h4><h1 id="doble">Dos</h1>',
        '<img src="/foto.webp"><svg role="img"><path d="M0 0h1"/></svg>',
        '<a href="/vacio"><svg aria-hidden="true"></svg></a>',
        '<button type="button"></button>',
        '<a href="https://example.com" rel="external" target="_blank">Fuera</a>',
        '<label for="otro">Busca</label>',
        '<input aria-describedby="ayuda" id="q" name="q">',
        '<span tabindex="2">Primero</span>',
        '<div aria-hidden="true"><button type="button">Oculto</button></div>',
        "<ul><div>Suelto</div></ul><li>Huérfano</li><dd>Sin lista</dd>",
        '<a href="/dentro"><button type="button">Botón</button></a>',
        "</main><main></main>",
      ].join("")
    );
    expect(headingProblems(broken)).toEqual([
      "2 h1 elements, not one",
      'h2 "Antes" comes after no heading',
      'h4 "Salto" comes after an h1',
    ]);
    expect(imageProblems(broken)).toEqual([
      '<img src="/foto.webp"> has no alt',
      '<svg role="img"> has no name',
    ]);
    expect(linkProblems(broken)).toEqual([
      '<a href="/vacio"> has no name',
      '<button type="button"> has no name',
      '<a href="https://example.com"> opens a new tab without rel="noopener"',
    ]);
    expect(fieldProblems(broken)).toEqual([
      '<input id="q" name="q"> has no label',
    ]);
    expect(idProblems(broken)).toEqual([
      'id "doble" appears 2 times',
      '<a href="#falta"> points to #falta, not on the page',
      '<label for="otro"> points to #otro, not on the page',
      '<input id="q" name="q"> points to #ayuda, not on the page',
    ]);
    expect(focusProblems(broken)).toEqual([
      "<span> has tabindex 2",
      '<button type="button"> takes focus under aria-hidden',
    ]);
    expect(structureProblems(broken)).toEqual([
      "2 <main> elements, not one",
      "<ul> holds a <div>",
      "<li> sits in a <main>, not a list",
      "<dd> sits outside a <dl>",
      '<button type="button"> sits inside <a href="/dentro">',
    ]);
  });
});
