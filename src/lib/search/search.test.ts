import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readContent } from "@/content/read-content";
import type { Cohort, Page, Program } from "@/content/schema";
import { CohortSchema, PageSchema, ProgramSchema } from "@/content/schema";
import { PRODUCTION_URL, parseBuildEnv, siteFor } from "@/lib/build-env";
import { agentMeta } from "@/lib/seo/agent";
import { indexLabels } from "../../../scripts/build-search-index.ts";
import { buildSearchIndex } from "./build-index";
import { normalize, queryTerms } from "./normalize";
import type { SearchDoc, SearchIndex } from "./score";
import { isSearchIndex, liveDocs, search } from "./score";

// Built on Nov 29, 2026 (Monterrey); cohorts are calendar days there, so
// every assertion holds in the three zones scripts/tz-test.sh runs.
const BUILT = new Date("2026-11-29T18:00:00Z");
const PRIVATE = /^\/(?:admin|api)(?:\/|$)/u;
const LABELS = indexLabels(process.cwd(), "es");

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

function cohort(programSlug: string, start: string, end: string): Cohort {
  return CohortSchema.parse({
    program: programSlug,
    start,
    end,
    city: "Monterrey",
    modality: "in-person",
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
  const index = buildSearchIndex(readContent(), "es", LABELS, new Date());

  it("holds no /admin or /api path", () => {
    expect(index.docs.length).toBeGreaterThan(0);
    expect(index.docs.filter((doc) => PRIVATE.test(doc.path))).toEqual([]);
  });

  it("stays under 30 KB gzipped", () => {
    expect(gzipSync(JSON.stringify(index)).length).toBeLessThan(30 * 1024);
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
