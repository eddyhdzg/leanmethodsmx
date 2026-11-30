import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { upcomingCohorts } from "@/content/cohort";
import { readContent } from "@/content/read-content";
import type { Cohort, Modality, Page, Program } from "@/content/schema";
import { CohortSchema, PageSchema, ProgramSchema } from "@/content/schema";
import { PRODUCTION_URL, parseBuildEnv, siteFor } from "@/lib/build-env";
import { agentMeta } from "@/lib/seo/agent";
import { indexLabels } from "../../../scripts/build-search-index.ts";
import type { IndexedContent } from "./build-index";
import { buildSearchIndex } from "./build-index";
import { normalize, queryTerms } from "./normalize";
import type { SearchDoc, SearchIndex } from "./score";
import { isSearchIndex, liveDocs, search } from "./score";

// Built on Nov 29, 2026 (Monterrey); cohorts are calendar days there, so
// every assertion holds in the three zones scripts/tz-test.sh runs.
const BUILT = new Date("2026-11-29T18:00:00Z");
const PRIVATE = /^\/(?:admin|api)(?:\/|$)/u;
const LABELS = indexLabels(process.cwd(), "es");
const DIACRITIC = /\p{Diacritic}/u;
const DIACRITICS = /\p{Diacritic}/gu;
/** Where a program without a page of its own leads (build-index.ts). */
const TRAINING = "/entrenamiento";

/** What a visitor types without accents: NFD, marks stripped, lowercase. */
function accentFree(text: string): string {
  return text.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
}

/** Upcoming cohorts whose program's name, typed, misses their own doc. */
function cohortsNotFound(
  index: SearchIndex,
  content: IndexedContent,
  now: Date
): Cohort[] {
  return upcomingCohorts(content.cohorts, now).filter((upcoming) => {
    const name =
      content.programs.find((p) => p.slug === upcoming.program)?.name ?? "";
    return !search(index, accentFree(name), now).some(
      ({ doc }) =>
        doc.kind === "cohort" && doc.title === name && doc.end === upcoming.end
    );
  });
}

function page(
  id: string,
  path: string,
  title: string,
  { body = "## Uno", locale = "es" } = {}
): Page {
  return PageSchema.parse({
    id,
    locale,
    path,
    title,
    description: `${title}: resumen de la página.`,
    body,
    updated: "2026-11-29",
  });
}

function program(slug: string, name: string): Program {
  return ProgramSchema.parse({
    slug,
    name,
    hours: 54,
    modalities: ["online", "in-person"],
    summary: `${name}, el programa.`,
  });
}

function cohort(
  programSlug: string,
  start: string,
  end: string,
  {
    city = "Monterrey",
    modality = "in-person",
  }: { city?: string | null; modality?: Modality } = {}
): Cohort {
  return CohortSchema.parse({
    program: programSlug,
    start,
    end,
    city,
    modality,
  });
}

const CONTENT = {
  pages: [
    page("inicio", "/", "Lean Methods México"),
    page("consultoria", "/consultoria", "Consultoría", {
      body: "## Planeación Estratégica\n\n## Lean Six Sigma",
    }),
    page(
      "planeacion-estrategica",
      "/consultoria/planeacion-estrategica",
      "Planeación estratégica"
    ),
    page("green-belt", "/entrenamiento/green-belt", "Certificación Green Belt"),
    page(
      "calendario",
      "/entrenamiento/calendario",
      "Calendario de entrenamientos"
    ),
    page("panel", "/admin", "Panel de administración"),
    page("salud", "/api/health", "Salud del API"),
    page("about", "/quienes-somos", "About us", { locale: "en" }),
  ],
  programs: [
    program("green-belt", "Green Belt"),
    program("black-belt", "Black Belt"),
  ],
  cohorts: [
    cohort("green-belt", "2027-03-03", "2027-06-02"),
    cohort("green-belt", "2024-11-03", "2025-03-02"),
    cohort("no-such-program", "2027-01-10", "2027-02-10"),
  ],
};

const INDEX = buildSearchIndex(CONTENT, "es", LABELS, BUILT);

// As the Sheet writes them: a city with an accent, and an online cohort
// with no city, shown as "En línea".
const WITH_COHORTS: IndexedContent = {
  ...CONTENT,
  cohorts: [
    cohort("black-belt", "2027-01-11", "2027-05-28", { city: "Querétaro" }),
    cohort("green-belt", "2027-02-01", "2027-03-15", {
      city: null,
      modality: "online",
    }),
  ],
};
const COHORT_INDEX = buildSearchIndex(WITH_COHORTS, "es", LABELS, BUILT);

function titles(index: SearchIndex, query: string, now = BUILT) {
  return search(index, query, now).map((hit) => hit.doc.title);
}

describe("normalize", () => {
  it("drops case, accents and punctuation", () => {
    expect(normalize("Planeación  Estratégica:")).toBe(
      "planeacion estrategica"
    );
    expect(normalize("ÑANDÚ, Diseño e Innovación")).toBe(
      "nandu diseno e innovacion"
    );
  });

  it("splits a query into words without stopwords or repeats", () => {
    expect(queryTerms("Cursos de Black Belt en Monterrey belt")).toEqual([
      "cursos",
      "black",
      "belt",
      "monterrey",
    ]);
    // A query of stopwords only keeps them.
    expect(queryTerms("de la")).toEqual(["de", "la"]);
    expect(queryTerms("  ¿?  ")).toEqual([]);
  });
});

describe("buildSearchIndex", () => {
  const paths = INDEX.docs.map((doc) => doc.path);

  it("never indexes /admin, /api or another locale's pages", () => {
    expect(paths.filter((path) => PRIVATE.test(path))).toEqual([]);
    expect(INDEX.docs.map((doc) => doc.title)).not.toContain("About us");
  });

  it("lists the pages by path, the home first", () => {
    expect(
      INDEX.docs.filter((doc) => doc.kind === "page").map((doc) => doc.path)
    ).toEqual([
      "/",
      "/consultoria",
      "/consultoria/planeacion-estrategica",
      "/entrenamiento/calendario",
    ]);
  });

  it("lists a program's own page once, as the program", () => {
    const greenBelt = INDEX.docs.filter(
      (doc) => doc.path === "/entrenamiento/green-belt" && doc.kind !== "cohort"
    );
    expect(greenBelt.map((doc) => [doc.kind, doc.title])).toEqual([
      ["program", "Green Belt"],
    ]);
    // Still found by the page's own words: its title says Certificación.
    expect(titles(INDEX, "certificacion")).toEqual(["Green Belt"]);
  });

  it("sends a program to its page, or to /entrenamiento without one", () => {
    const programs = INDEX.docs.filter((doc) => doc.kind === "program");
    expect(programs.map((doc) => [doc.title, doc.path])).toEqual([
      ["Green Belt", "/entrenamiento/green-belt"],
      ["Black Belt", "/entrenamiento"],
    ]);
    expect(programs[0]?.snippet).toBe(
      "54 horas · En línea · Presencial. Green Belt, el programa."
    );
  });

  it("keeps only upcoming cohorts of known programs, dated in Spanish", () => {
    const cohorts = INDEX.docs.filter((doc) => doc.kind === "cohort");
    expect(cohorts).toHaveLength(1);
    expect(cohorts[0]).toMatchObject({
      title: "Green Belt",
      path: "/entrenamiento/green-belt",
      snippet:
        "Del 3 de marzo de 2027 al 2 de junio de 2027 · Presencial, Monterrey",
      end: "2027-06-02",
    });
  });

  it("stores the matched text normalized", () => {
    const planeacion = INDEX.docs.find(
      (doc) => doc.path === "/consultoria/planeacion-estrategica"
    );
    expect(planeacion?.match.title).toBe("planeacion estrategica");
    const consultoria = INDEX.docs.find((doc) => doc.path === "/consultoria");
    expect(consultoria?.match.headings).toBe(
      "planeacion estrategica lean six sigma"
    );
  });
});

describe("search", () => {
  it("finds Planeación estratégica without the accents, first", () => {
    expect(titles(INDEX, "planeacion")[0]).toBe("Planeación estratégica");
    expect(titles(INDEX, "PLANEACIÓN")[0]).toBe("Planeación estratégica");
  });

  it("matches the start of a word while typing", () => {
    expect(titles(INDEX, "plane")).toContain("Planeación estratégica");
  });

  it("finds the Green Belt program and its upcoming cohort", () => {
    const kinds = search(INDEX, "green", BUILT).map(
      (hit) => `${hit.doc.kind} ${hit.doc.title}`
    );
    expect(kinds).toEqual(
      expect.arrayContaining(["program Green Belt", "cohort Green Belt"])
    );
  });

  it("ranks a whole title match at 1 and needs every word", () => {
    const [best] = search(INDEX, "black belt", BUILT);
    expect(best?.doc.title).toBe("Black Belt");
    expect(best?.score).toBe(1);
    expect(titles(INDEX, "black belt")).not.toContain("Green Belt");
  });

  it("falls back to any word when no doc has them all", () => {
    expect(titles(INDEX, "green zzzz")).toContain("Green Belt");
    expect(titles(INDEX, "zzzz")).toEqual([]);
    expect(titles(INDEX, "   ")).toEqual([]);
  });

  it("drops a cohort the day after its last class, index or not", () => {
    const dayAfter = new Date("2027-06-03T18:00:00Z");
    const kinds = search(INDEX, "green", dayAfter).map((hit) => hit.doc.kind);
    expect(kinds).not.toContain("cohort");
    expect(kinds).toContain("program");
  });

  it("finds every upcoming cohort by its program's name", () => {
    expect(upcomingCohorts(WITH_COHORTS.cohorts, BUILT)).toHaveLength(2);
    expect(cohortsNotFound(COHORT_INDEX, WITH_COHORTS, BUILT)).toEqual([]);
  });

  it("finds a cohort by its accented city and by En línea, typed without accents", () => {
    const found = (query: string) =>
      search(COHORT_INDEX, query, BUILT).map((hit) => [
        hit.doc.kind,
        hit.doc.title,
        hit.doc.snippet,
      ]);
    expect(found("queretaro")).toEqual([
      [
        "cohort",
        "Black Belt",
        "Del 11 de enero de 2027 al 28 de mayo de 2027 · Presencial, Querétaro",
      ],
    ]);
    // Every program here is taught online too, so they match as well.
    expect(found("linea").filter(([kind]) => kind === "cohort")).toEqual([
      [
        "cohort",
        "Green Belt",
        "Del 1 de febrero de 2027 al 15 de marzo de 2027 · En línea",
      ],
    ]);
  });

  it("never returns /admin or /api, even from a hand-made index", () => {
    const leak = (path: string): SearchDoc => ({
      kind: "page",
      path,
      title: "Lean",
      snippet: "",
      match: { title: "lean", headings: "", text: "" },
      end: null,
    });
    const leaky: SearchIndex = {
      locale: "es",
      docs: [leak("/admin"), leak("/admin/entrar"), leak("/api/health")],
    };
    expect(liveDocs(leaky, BUILT)).toEqual([]);
    expect(search(leaky, "lean", BUILT)).toEqual([]);
  });
});

describe("isSearchIndex", () => {
  it("takes an index as the build writes it and the palette reads it", () => {
    // The plugin emits JSON.stringify(index); the palette gets response.json().
    const written = JSON.stringify(INDEX);
    expect(isSearchIndex(JSON.parse(written))).toBe(true);
  });

  it("refuses anything else", () => {
    const [doc] = INDEX.docs;
    for (const broken of [
      null,
      [],
      { locale: "fr", docs: [] },
      { locale: "es", docs: [{ ...doc, kind: "post" }] },
      { locale: "es", docs: [{ ...doc, match: { title: "x" } }] },
      { locale: "es", docs: [{ ...doc, end: 3 }] },
    ]) {
      expect(isSearchIndex(broken)).toBe(false);
    }
  });
});

describe("the site's index", () => {
  // As the build makes it (scripts/build-search-index.ts), on one clock.
  const content = readContent();
  const now = new Date();
  const index = buildSearchIndex(content, "es", LABELS, now);
  const spanish = content.pages.filter((p) => p.locale === "es");
  const programNamed = (slug: string) =>
    content.programs.find((p) => p.slug === slug)?.name;
  // A program's page is listed once, as the program.
  const pages = spanish.map((p) => ({
    query: accentFree(p.title),
    title: programNamed(p.id) ?? p.title,
    path: p.path,
  }));
  const programs = content.programs.map((p) => ({
    query: accentFree(p.name),
    name: p.name,
    path: spanish.find((s) => s.id === p.slug)?.path ?? TRAINING,
  }));

  it("holds no /admin or /api path", () => {
    expect(index.docs.length).toBeGreaterThan(0);
    expect(index.docs.filter((doc) => PRIVATE.test(doc.path))).toEqual([]);
  });

  it("stays under 30 KB gzipped", () => {
    expect(gzipSync(JSON.stringify(index)).length).toBeLessThan(30 * 1024);
  });

  it("leads to every page content/sources.json lists, and nowhere else", () => {
    expect(new Set(index.docs.map((doc) => doc.path))).toEqual(
      new Set(content.sources.pages.map((source) => source.path))
    );
  });

  it("has accented titles, so the queries really drop accents", () => {
    const accented = [
      ...spanish.map((p) => p.title),
      ...content.programs.map((p) => p.name),
    ].filter((title) => DIACRITIC.test(title.normalize("NFD")));
    expect(accented.length).toBeGreaterThan(0);
  });

  it.each(pages)("ranks $title first for $query", ({ query, title, path }) => {
    expect(search(index, query, now)[0]?.doc).toMatchObject({ title, path });
  });

  it.each(programs)(
    "ranks the program $name first for $query",
    ({ query, name, path }) => {
      expect(search(index, query, now)[0]?.doc).toMatchObject({
        kind: "program",
        title: name,
        path,
      });
    }
  );

  // None today (content/cohorts.json holds past ones); the Sheet adds them.
  it("finds every upcoming cohort by its program's name", () => {
    expect(cohortsNotFound(index, content, now)).toEqual([]);
  });
});

describe("agentMeta", () => {
  it("points agents at this build's host", () => {
    const tags = agentMeta("es", { url: PRODUCTION_URL, indexable: true });
    expect(tags.map((tag) => tag.name)).toEqual([
      "agent:instructions",
      "agent:endpoint",
      "agent:method",
      "agent:documentation",
    ]);
    expect(tags[1]?.content).toBe(
      "https://leanmethodsmx.eddyhdzg.workers.dev/.well-known/search"
    );
    expect(tags[0]?.content).toContain(`GET ${tags[1]?.content}?q=`);
  });

  it("points a PR preview at its own host", () => {
    const preview = siteFor(parseBuildEnv({ PR_NUMBER: "9" }));
    expect(agentMeta("es", preview)[1]?.content).toBe(
      "https://leanmethodsmx-pr-9.eddyhdzg.workers.dev/.well-known/search"
    );
  });
});

describe("the program table's entry (content/program-matrix.json)", () => {
  // The site's own index, as the build makes it.
  const site = buildSearchIndex(readContent(), "es", LABELS, BUILT);
  const TABLE = "Programas: qué fases cubre cada certificación";

  it.each(["upgrade", "yellow belt lean", "matriz"])(
    "answers ?q=%s",
    (query) => {
      expect(titles(site, query)).toContain(TABLE);
    }
  );

  it("leads to ¿Qué programa elegir? and reads the table out", () => {
    const doc = site.docs.find((d) => d.title === TABLE);
    expect(doc?.path).toBe("/entrenamiento/que-programa-elegir");
    expect(doc?.snippet).toContain("Upgrade GB to BB: Avanzado: Definición");
  });

  it("is left out of an index without the table's page", () => {
    expect(INDEX.docs.map((d) => d.title)).not.toContain(TABLE);
  });
});
