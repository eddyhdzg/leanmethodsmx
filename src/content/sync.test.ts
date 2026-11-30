import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ContentFiles } from "./load";
import { ContentError, loadContent } from "./load";
import { readContentFiles } from "./read-content";
import type { GoogleDoc } from "./sync";
import {
  cohortsFromSheet,
  docToPage,
  modalities,
  pageFile,
  programsFromSheet,
  sheetDate,
  testimonialsFromSheet,
} from "./sync";

const PROGRAMAS = [
  ["slug", "programa", "horas", "modalidades", "Módulos", "resumen", "fuente"],
  ["green-belt", "Green Belt", 54, "En línea", 4, "Proyectos de mejora.", "x"],
  [
    "black-belt",
    "Black Belt",
    192,
    "Presencial o en línea",
    "",
    "Expertos.",
    "",
  ],
];

describe("programsFromSheet", () => {
  it("reads hours, modalities and modules (Green Belt: 54 h, en línea)", () => {
    const { data, problems } = programsFromSheet(PROGRAMAS);
    expect(problems).toEqual([]);
    expect(data).toEqual([
      {
        slug: "green-belt",
        name: "Green Belt",
        hours: 54,
        modalities: ["online"],
        modules: 4,
        summary: "Proyectos de mejora.",
      },
      {
        slug: "black-belt",
        name: "Black Belt",
        hours: 192,
        modalities: ["in-person", "online"],
        modules: null,
        summary: "Expertos.",
      },
    ]);
  });

  it("names a missing column and a modality it does not know", () => {
    const { problems } = programsFromSheet([
      ["slug", "programa", "horas", "modalidades"],
      ["green-belt", "Green Belt", 54, "A distancia"],
    ]);
    expect(problems).toEqual([
      'Sheet tab Programas: missing the column "resumen"',
      'Sheet tab Programas, row 2: modalidades "A distancia" must be En línea, Presencial or Híbrido',
    ]);
  });
});

describe("cohortsFromSheet", () => {
  const programs = programsFromSheet(PROGRAMAS).data;
  const header = [
    "programa",
    "horas",
    "formato",
    "inicio",
    "fin",
    "ciudad",
    "modalidad",
    "estado",
    "notas",
  ];

  it("reads Sheets serial dates and keeps the status", () => {
    // 45599 is 2024-11-03 in a Google Sheet.
    const { data, problems } = cohortsFromSheet(
      [
        header,
        ["Green Belt", "", "", 45_599, "2025-03-02", "", "En línea", "pasada"],
        [],
        [
          "black-belt",
          192,
          "Abierto",
          "2027-01-15",
          "2027-06-30",
          "Monterrey",
          "Presencial",
          "abierta",
          "nota",
        ],
      ],
      programs
    );
    expect(problems).toEqual([]);
    expect(data).toEqual([
      {
        program: "green-belt",
        start: "2024-11-03",
        end: "2025-03-02",
        city: null,
        modality: "online",
        hours: null,
        format: null,
        status: "pasada",
      },
      {
        program: "black-belt",
        start: "2027-01-15",
        end: "2027-06-30",
        city: "Monterrey",
        modality: "in-person",
        hours: 192,
        format: "Abierto",
        status: "abierta",
      },
    ]);
  });

  it("names the row of an unknown program or a bad date", () => {
    const { problems } = cohortsFromSheet(
      [
        header,
        ["White Belt", "", "", "mañana", "2027-01-01", "", "En línea", ""],
      ],
      programs
    );
    expect(problems).toEqual([
      'Sheet tab Fechas, row 2: programa "White Belt" is not in the Programas tab',
      'Sheet tab Fechas, row 2: inicio "mañana" is not a date',
    ]);
  });
});

describe("testimonialsFromSheet", () => {
  it("keeps only the rows with permiso = sí", () => {
    const { data } = testimonialsFromSheet([
      ["nombre", "puesto", "empresa", "texto", "foto_url", "permiso"],
      ["Ana López", "Gerente", "Ejemplo", "Muy útil.", "", "Sí"],
      ["Luis Pérez", "", "", "No publicar.", "", "no"],
      ["Sin permiso", "", "", "Tampoco.", "", ""],
    ]);
    expect(data).toEqual([
      {
        name: "Ana López",
        role: "Gerente",
        company: "Ejemplo",
        text: "Muy útil.",
        photoUrl: null,
      },
    ]);
  });
});

describe("sheet values", () => {
  it("read dates and modalities in the ways people type them", () => {
    expect(sheetDate("45599")).toBe("2024-11-03");
    expect(sheetDate("3/11/2024")).toBeNull();
    expect(modalities("Híbrido")).toEqual(["hybrid"]);
    expect(modalities("presencial y en linea")).toEqual([
      "in-person",
      "online",
    ]);
  });
});

const paragraph = (
  namedStyleType: string,
  runs: { content: string; bold?: boolean; italic?: boolean; url?: string }[],
  bullet?: { listId: string; nestingLevel?: number }
) => ({
  paragraph: {
    paragraphStyle: { namedStyleType },
    ...(bullet ? { bullet } : {}),
    elements: runs.map(({ content, bold, italic, url }) => ({
      textRun: {
        content,
        textStyle: { bold, italic, ...(url ? { link: { url } } : {}) },
      },
    })),
  },
});

describe("docToPage", () => {
  const doc: GoogleDoc = {
    lists: {
      bullets: { listProperties: { nestingLevels: [{}, {}] } },
      numbers: {
        listProperties: { nestingLevels: [{ glyphType: "DECIMAL" }] },
      },
    },
    body: {
      content: [
        paragraph("TITLE", [{ content: "Certificación Green Belt\n" }]),
        paragraph("SUBTITLE", [{ content: "Lidera proyectos de mejora.\n" }]),
        paragraph("NORMAL_TEXT", [
          { content: "Un Green Belt " },
          { content: "lidera ", bold: true },
          { content: "proyectos 2024–2025 " },
          {
            content: "con nosotros",
            url: "https://leanmethods.com.mx/contacto/",
          },
          { content: ".\n" },
        ]),
        paragraph("HEADING_2", [{ content: "Contenidos por módulo\n" }]),
        paragraph("NORMAL_TEXT", [{ content: "Módulo Lean\n" }], {
          listId: "bullets",
        }),
        paragraph(
          "NORMAL_TEXT",
          [{ content: "Desperdicio y valor\n", italic: true }],
          {
            listId: "bullets",
            nestingLevel: 1,
          }
        ),
        paragraph("HEADING_3", [{ content: "Pasos\n" }]),
        paragraph("NORMAL_TEXT", [{ content: "Definir\n" }], {
          listId: "numbers",
        }),
      ],
    },
  };

  it("turns the Doc into the page's Markdown", () => {
    const page = docToPage(doc);
    expect(page.problems).toEqual([]);
    expect(page.title).toBe("Certificación Green Belt");
    expect(page.description).toBe("Lidera proyectos de mejora.");
    expect(page.sections).toEqual(["Contenidos por módulo"]);
    expect(page.body).toBe(
      [
        "Un Green Belt **lidera** proyectos 2024-2025 [con nosotros](/contacto).",
        "",
        "## Contenidos por módulo",
        "",
        "- Módulo Lean",
        "  - *Desperdicio y valor*",
        "",
        "### Pasos",
        "",
        "1. Definir",
        "",
      ].join("\n")
    );
  });

  it("refuses tables and a Doc without its title and description", () => {
    const page = docToPage({
      body: {
        content: [
          { table: {} },
          paragraph("HEADING_2", [{ content: "Sección\n" }]),
        ],
      },
    });
    expect(page.problems).toEqual([
      "tables are not supported: use a list",
      "no title: write it with the Title style",
      "no description: write it with the Subtitle style (160 characters at most)",
    ]);
  });

  it("turns a line break inside a paragraph (Shift+Enter) into a space", () => {
    // The Docs API sends it as U+000B (\v), and a run can end on it.
    const page = docToPage({
      body: {
        content: [
          paragraph("TITLE", [{ content: "Certificación\vGreen Belt\n" }]),
          paragraph("SUBTITLE", [
            { content: "Lidera proyectos\vde mejora.\n" },
          ]),
          paragraph("HEADING_2", [{ content: "Contenidos\vpor módulo\n" }]),
          paragraph("NORMAL_TEXT", [
            { content: "Primera línea\v", bold: true },
            { content: "segunda línea.\v\n" },
          ]),
        ],
      },
    });
    expect(page.problems).toEqual([]);
    expect(page.title).toBe("Certificación Green Belt");
    expect(page.description).toBe("Lidera proyectos de mejora.");
    expect(page.sections).toEqual(["Contenidos por módulo"]);
    expect(page.body).toBe(
      "## Contenidos por módulo\n\n**Primera línea** segunda línea.\n"
    );
  });
});

const SITE_LINKS: [url: string, href: string][] = [
  // Until the domain moves (M4) it serves WordPress: an old path goes where
  // its 301 does (src/lib/redirects.ts), the target's own anchor first.
  [
    "https://leanmethods.com.mx/green-belt-detalle/",
    "/entrenamiento/green-belt",
  ],
  ["https://www.leanmethods.com.mx/contacto-2/", "/contacto"],
  ["https://leanmethods.com.mx/champion-detalle", "/entrenamiento/champion"],
  [
    "https://leanmethods.com.mx/mensaje-del-director/",
    "/quienes-somos#mensaje-del-director",
  ],
  [
    "http://leanmethods.com.mx/que-programa-elegir/upgrade/",
    "/entrenamiento/upgrade-black-belt",
  ],
  [
    "https://leanmethods.com.mx/black-belt-detalle/#temario",
    "/entrenamiento/black-belt#temario",
  ],
  [
    "https://leanmethods.com.mx/mensaje-del-director/#inicio",
    "/quienes-somos#mensaje-del-director",
  ],
  // A page of this site keeps its path.
  [
    "https://leanmethods.com.mx/entrenamiento/green-belt/",
    "/entrenamiento/green-belt",
  ],
  [
    "https://leanmethods.com.mx/quienes-somos#nuestras-raices",
    "/quienes-somos#nuestras-raices",
  ],
  ["https://leanmethods.com.mx", "/"],
];

/** A Doc with its Title and Subtitle, then one paragraph linking each URL. */
function docLinking(urls: readonly string[]): GoogleDoc {
  return {
    body: {
      content: [
        paragraph("TITLE", [{ content: "Contacto\n" }]),
        paragraph("SUBTITLE", [{ content: "Escríbanos.\n" }]),
        ...urls.map((url) =>
          paragraph("NORMAL_TEXT", [
            { content: "Vea " },
            { content: "esta página", url },
            { content: ".\n" },
          ])
        ),
      ],
    },
  };
}

/** What loadContent reports for `files`: nothing when they are valid. */
function contentProblems(files: ContentFiles): string[] {
  try {
    loadContent(files);
  } catch (error) {
    if (error instanceof ContentError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe("a Doc's link to leanmethods.com.mx", () => {
  it.each(SITE_LINKS)("%s links to %s", (url, href) => {
    expect(docToPage(docLinking([url])).body).toBe(
      `Vea [esta página](${href}).\n`
    );
  });

  it("leaves a link to another site as it is", () => {
    expect(docToPage(docLinking(["https://www.leanmethods.com/"])).body).toBe(
      "Vea [esta página](https://www.leanmethods.com/).\n"
    );
  });

  it("passes the build's link check, which still flags a link to no page", () => {
    const files = readContentFiles();
    const page = docToPage(
      docLinking([
        ...SITE_LINKS.map(([url]) => url),
        "https://leanmethods.com.mx/no-existe/",
      ])
    );
    expect(page.problems).toEqual([]);
    files["content/es/contacto.md"] = pageFile(page, "2026-11-29");
    expect(contentProblems(files)).toEqual([
      'content/es/contacto.md: link to "/no-existe", which is not a page',
    ]);
  });
});

/** scripts/sync-content.ts as sync-content.yml runs it, given `key` as the
 * GOOGLE_SERVICE_ACCOUNT_JSON secret (none when undefined). */
function runSync(key: string | undefined) {
  const dir = mkdtempSync(join(tmpdir(), "sync-content-"));
  const summary = join(dir, "summary.md");
  const output = join(dir, "output");
  const run = spawnSync(process.execPath, ["scripts/sync-content.ts"], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_OUTPUT: output,
      ...(key === undefined ? {} : { GOOGLE_SERVICE_ACCOUNT_JSON: key }),
    },
  });
  const read = (file: string) =>
    existsSync(file) ? readFileSync(file, "utf8") : "";
  return {
    status: run.status,
    log: run.stdout,
    summary: read(summary),
    output: read(output),
  };
}

describe("the sync without GOOGLE_SERVICE_ACCOUNT_JSON", () => {
  // Actions passes a secret that does not exist as "".
  it.each([
    ["unset", undefined],
    ["empty", ""],
  ])(
    "logs exactly one line, notes it in the job summary and ends green (%s)",
    (_, key) => {
      const run = runSync(key);
      expect(run.log).toBe("skipped: no GOOGLE_SERVICE_ACCOUNT_JSON\n");
      expect(run.summary).toContain(
        "> skipped: no GOOGLE_SERVICE_ACCOUNT_JSON. Nothing was synced."
      );
      expect(run.output).toBe("synced=false\n");
      expect(run.status).toBe(0);
    }
  );

  it("fails instead of skipping when the secret is there but unreadable", () => {
    const run = runSync("not a service account");
    expect(run.status).toBe(1);
    expect(run.log).not.toContain("skipped");
    expect(run.summary).toContain("### Content sync failed");
    expect(run.output).toBe("");
  });
});

// The sync dispatches ci.yml and pr-preview.yml on its branch and marks their
// commit statuses pending; each dispatched run's report job then posts its
// result under the same context. A renamed context leaves a status pending
// for good in the pull request's merge box, so the names are pinned here.
const POSTED_CONTEXT_RE =
  /-f context=(?:"(?<quoted>[^"$]+)"|(?<bare>[^\s"$]+))/gu;
const PENDING_LOOP_RE = /for context in (?<names>(?:"[^"]+" ?)+); do/u;
const QUOTED_RE = /"(?<name>[^"]+)"/gu;

const workflow = (file: string) =>
  readFileSync(join(".github", "workflows", file), "utf8");

/** Every literal `-f context=` a workflow's `gh api` status calls post. */
function postedContexts(yaml: string): string[] {
  return [...yaml.matchAll(POSTED_CONTEXT_RE)].flatMap(
    (match) => match.groups?.quoted ?? match.groups?.bare ?? []
  );
}

/** The contexts the sync's loop marks pending. */
function pendingContexts(yaml: string): string[] {
  const names = PENDING_LOOP_RE.exec(yaml)?.groups?.names ?? "";
  return [...names.matchAll(QUOTED_RE)].flatMap(
    (match) => match.groups?.name ?? []
  );
}

describe("the commit statuses of the sync's dispatched runs", () => {
  it("are CI and PR preview, which the sync marks pending", () => {
    expect(pendingContexts(workflow("sync-content.yml"))).toEqual([
      "CI",
      "PR preview",
    ]);
  });

  it.each([
    ["ci.yml", "CI"],
    ["pr-preview.yml", "PR preview"],
  ])("%s posts its result as %s", (file, context) => {
    expect(postedContexts(workflow(file))).toEqual([context]);
  });
});
