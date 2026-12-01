import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { z } from "zod";
import { localized } from "../src/content/load.ts";
import { readContent } from "../src/content/read-content.ts";
import type { Locale } from "../src/content/schema.ts";
import type { IndexLabels } from "../src/lib/search/build-index.ts";
import { buildSearchIndex } from "../src/lib/search/build-index.ts";
import type { SearchIndex } from "../src/lib/search/score.ts";

/**
 * The search index, built inside `vite build` (and `vite dev`) from the
 * content layer, one per locale: `/search/es.json` for the palette, and
 * the same object as `virtual:search-index` for /.well-known/search, which
 * runs in the Worker. Brief 03; docs/search.md.
 */

const VIRTUAL = "virtual:search-index";
const RESOLVED = `\0${VIRTUAL}`;
const DEV_URL = /^\/search\/(?<locale>[a-z]{2})\.json(?:\?|$)/u;
const PLACEHOLDER = /\{(?<name>\w+)\}/gu;

/** As HTML_LANG (src/lib/i18n.ts), which needs Paraglide's compiled runtime. */
const DATE_LOCALE: Record<Locale, string> = { es: "es-MX", en: "en" };

/** The catalog keys the index prints (messages/<locale>.json). */
const Messages = z.object({
  program_hours: z.string(),
  modality_online: z.string(),
  modality_in_person: z.string(),
  modality_hybrid: z.string(),
  search_cohort_dates: z.string(),
  matrix_search_title: z.string(),
  matrix_search_words: z.string(),
});

/** Fills `{name}` placeholders as Paraglide does for a plain message. */
function fill(template: string, values: Record<string, string>): string {
  return template.replace(
    PLACEHOLDER,
    (whole, name: string) => values[name] ?? whole
  );
}

/**
 * The labels in `locale`, read from the catalog JSON itself: this runs while
 * the config loads, before Paraglide compiles `src/paraglide`.
 */
export function indexLabels(root: string, locale: Locale): IndexLabels {
  const messages = Messages.parse(
    JSON.parse(readFileSync(join(root, "messages", `${locale}.json`), "utf8"))
  );
  const day = new Intl.DateTimeFormat(DATE_LOCALE[locale], {
    day: "numeric",
    month: "long",
    year: "numeric",
    // A calendar day, not an instant: read it back exactly as written.
    timeZone: "UTC",
  });
  const date = (value: string) => day.format(new Date(`${value}T00:00:00Z`));
  return {
    hours: (hours) => fill(messages.program_hours, { hours: String(hours) }),
    matrix: {
      title: messages.matrix_search_title,
      words: messages.matrix_search_words,
    },
    modality: {
      online: messages.modality_online,
      "in-person": messages.modality_in_person,
      hybrid: messages.modality_hybrid,
    },
    dates: (start, end) =>
      fill(messages.search_cohort_dates, {
        start: date(start),
        end: date(end),
      }),
  };
}

function isLocale(value: string | undefined): value is Locale {
  return value === "es" || value === "en";
}

/**
 * Spanish always, English with FEATURE_EN.
 *
 * ponytail: built once per process, so in `vite dev` a content edit shows up
 * after a restart. Watch `content/` here if that ever gets in the way.
 */
export function searchIndex({ english }: { english: boolean }): Plugin {
  let root = process.cwd();
  let indexes: Partial<Record<Locale, SearchIndex>> | null = null;
  const build = (): Partial<Record<Locale, SearchIndex>> => {
    const content = readContent();
    const now = new Date();
    const locales: Locale[] = english ? ["es", "en"] : ["es"];
    return Object.fromEntries(
      locales.map((locale) => [
        locale,
        buildSearchIndex(
          // The programs' names and summaries, and the table, in `locale`.
          { ...content, ...localized(content, locale) },
          locale,
          indexLabels(root, locale),
          now
        ),
      ])
    );
  };
  const built = () => {
    indexes ??= build();
    return indexes;
  };

  return {
    name: "leanmethodsmx:search-index",
    configResolved(config) {
      ({ root } = config);
    },
    resolveId(id) {
      return id === VIRTUAL ? RESOLVED : undefined;
    },
    load(id) {
      return id === RESOLVED
        ? `export const searchIndexes = ${JSON.stringify(built())};`
        : undefined;
    },
    // Static assets of the client build, served before the Worker runs.
    generateBundle() {
      if (this.environment.name !== "client") {
        return;
      }
      for (const [locale, index] of Object.entries(built())) {
        this.emitFile({
          type: "asset",
          fileName: `search/${locale}.json`,
          source: JSON.stringify(index),
        });
      }
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const locale = DEV_URL.exec(request.url ?? "")?.groups?.locale;
        const index = isLocale(locale) ? built()[locale] : undefined;
        if (!index) {
          next();
          return;
        }
        response.setHeader("content-type", "application/json; charset=utf-8");
        response.end(JSON.stringify(index));
      });
    },
  };
}
