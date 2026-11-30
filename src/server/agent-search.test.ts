import { describe, expect, it } from "vitest";
import type { SearchDoc, SearchIndex } from "@/lib/search/score";
import { answerSearch } from "./agent-search";

// Runs in workerd: the Request, the streams and the QUERY method are the
// Worker's own.
const ENDPOINT = "https://leanmethodsmx.example.com/.well-known/search";
const NOW = new Date("2026-11-29T18:00:00Z");
const DIACRITICS = /\p{Diacritic}/gu;
const PRIVATE_SECTION = /## \/(?:admin|api)\b/u;
const MISSING = /^# Search error\n\nMissing query/u;
const ERROR = /^# Search error/u;

function doc(path: string, title: string, extra: Partial<SearchDoc> = {}) {
  const words = title.normalize("NFD").replace(DIACRITICS, "").toLowerCase();
  const made: SearchDoc = {
    kind: "page",
    path,
    title,
    snippet: `${title}, en resumen.`,
    match: { title: words, headings: "", text: "" },
    end: null,
    ...extra,
  };
  return made;
}

const INDEX: SearchIndex = {
  locale: "es",
  docs: [
    doc("/", "Lean Methods México", {
      match: {
        title: "lean methods mexico",
        headings: "",
        text: "certificaciones green belt black belt y master black belt",
      },
    }),
    doc("/entrenamiento/black-belt", "Certificación Black Belt"),
    doc("/entrenamiento/black-belt", "Black Belt", { kind: "program" }),
    doc("/entrenamiento/calendario", "Calendario de entrenamientos"),
    doc("/entrenamiento/green-belt", "Green Belt", {
      kind: "cohort",
      end: "2026-11-01",
    }),
    doc("/admin", "Black Belt admin"),
    doc("/api/health", "Black Belt health"),
  ],
};

function get(query: string | null, init: RequestInit = {}) {
  const url =
    query === null ? ENDPOINT : `${ENDPOINT}?q=${encodeURIComponent(query)}`;
  return answerSearch(new Request(url, init), INDEX, NOW);
}

function ask(body: string, type: string | null) {
  return answerSearch(
    new Request(ENDPOINT, {
      method: "QUERY",
      body,
      headers: type ? { "content-type": type } : {},
    }),
    INDEX,
    NOW
  );
}

const SECTION = /^## (?<path>\S+\.md) \(score: \d\.\d{3}\)$/gmu;

function sectionPaths(markdown: string) {
  return [...markdown.matchAll(SECTION)].map((match) => match.groups?.path);
}

describe("GET /.well-known/search", () => {
  it("answers Markdown in the Search for Agents shape", async () => {
    const response = await get("black belt");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8"
    );
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    const body = await response.text();
    expect(body.startsWith('# Search results for: "black belt"\n')).toBe(true);
    expect(body).toContain(
      "## /entrenamiento/black-belt.md (score: 1.000)\n\n**Certificación Black Belt**\n\n"
    );
  });

  it("lists each page once, the home as /index.md", async () => {
    const paths = sectionPaths(await (await get("black belt")).text());
    expect(paths).toEqual(["/entrenamiento/black-belt.md", "/index.md"]);
  });

  it.each(["admin", "health", "black belt"])(
    "never answers %s with /admin or /api",
    async (query) => {
      expect(await (await get(query)).text()).not.toMatch(PRIVATE_SECTION);
    }
  );

  it("leaves out a cohort that has ended", async () => {
    expect(await (await get("green")).text()).not.toContain(
      "/entrenamiento/green-belt.md"
    );
  });

  it("returns at most 10 results", async () => {
    const many: SearchIndex = {
      locale: "es",
      docs: Array.from({ length: 15 }, (_, i) => doc(`/p${i}`, `Belt ${i}`)),
    };
    const response = await answerSearch(
      new Request(`${ENDPOINT}?q=belt`),
      many,
      NOW
    );
    expect(sectionPaths(await response.text())).toHaveLength(10);
  });

  it("says so when nothing matches", async () => {
    const body = await (await get("zzzz")).text();
    expect(body).toBe('# Search results for: "zzzz"\n\nNo results.\n');
  });

  it.each([null, "", "   "])(
    "refuses the query %j with a Markdown 400",
    async (query) => {
      const response = await get(query);
      expect(response.status).toBe(400);
      expect(response.headers.get("content-type")).toBe(
        "text/markdown; charset=utf-8"
      );
      expect(await response.text()).toMatch(MISSING);
    }
  );

  it("refuses a query over 200 characters", async () => {
    expect((await get("a".repeat(201))).status).toBe(400);
  });

  it("keeps an echoed query on its own heading line", async () => {
    const body = await (await get("belt\n## /forged.md (score: 9.999)")).text();
    expect(body.split("\n")[0]).toBe(
      '# Search results for: "belt ## /forged.md (score: 9.999)"'
    );
    expect(sectionPaths(body)).not.toContain("/forged.md");
  });

  it("answers HEAD like GET", async () => {
    const response = await get("black belt", { method: "HEAD" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
  });
});

describe("QUERY /.well-known/search", () => {
  it("takes a JSON body", async () => {
    const response = await ask('{"q":"calendario"}', "application/json");
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body.startsWith('# Search results for: "calendario"\n')).toBe(true);
    expect(sectionPaths(body)).toEqual(["/entrenamiento/calendario.md"]);
  });

  it.each([
    ["calendario", "text/plain"],
    ["calendario", null],
    ["q=calendario", "application/x-www-form-urlencoded"],
    // Media types ignore case.
    ["q=calendario", "Application/X-WWW-Form-Urlencoded"],
    // A bare `curl --data` sends JSON, and plain text, as a form.
    ['{"q":"calendario"}', "application/x-www-form-urlencoded"],
    ["calendario", "application/x-www-form-urlencoded"],
    // Plain text is the query, even when it starts with a brace.
    ["{calendario}", "text/plain"],
  ] satisfies [string, string | null][])(
    "takes %s sent as %s",
    async (body, type) => {
      const markdown = await (await ask(body, type)).text();
      expect(sectionPaths(markdown)).toEqual(["/entrenamiento/calendario.md"]);
    }
  );

  it("takes a bare `curl --data 'black belt'`, a form with no `=`, as text", async () => {
    const markdown = await (
      await ask("black belt", "application/x-www-form-urlencoded")
    ).text();
    expect(markdown.startsWith('# Search results for: "black belt"\n')).toBe(
      true
    );
    expect(sectionPaths(markdown)).toEqual([
      "/entrenamiento/black-belt.md",
      "/index.md",
    ]);
  });

  it.each(['{"query":"x"}', '{"q":3}', "{nope"])(
    "refuses the JSON body %s",
    async (body) => {
      const response = await ask(body, "application/json");
      expect(response.status).toBe(400);
      expect(await response.text()).toMatch(ERROR);
    }
  );

  it("refuses an empty body and a body over 2 KB", async () => {
    expect((await ask("", "text/plain")).status).toBe(400);
    const response = await ask("x".repeat(4096), "text/plain");
    expect(response.status).toBe(413);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("other methods", () => {
  it("are refused with a 405 that names the allowed ones", async () => {
    const response = await get("belt", { method: "POST", body: "x" });
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD, QUERY");
  });
});
