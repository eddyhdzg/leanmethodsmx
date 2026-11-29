import { z } from "zod";

/**
 * The Contenido card: links to each page's Google Doc and the programs and
 * dates Sheet, from brief 02's content/sources.json. A glob, so the build
 * passes while the file does not exist yet; the card hides until it does.
 *
 * Expected shape: `{ "sheetId": "<id>", "docs": { "<page>": "<doc id>" } }`.
 * A page whose Doc does not exist yet may map to "" or null.
 */
const files = import.meta.glob<unknown>("/content/sources.json", {
  eager: true,
  import: "default",
});

const SourcesSchema = z.object({
  sheetId: z.string().min(1),
  docs: z.record(z.string(), z.string().nullable()).default({}),
});

const SYNC_RUNS =
  "https://github.com/eddyhdzg/leanmethodsmx/actions/workflows/sync-content.yml";

export interface ContentLinks {
  docs: { page: string; url: string }[];
  sheet: string;
  sync: string;
}

/** The card's links from content/sources.json, or null to hide it. */
export function contentLinks(): ContentLinks | null {
  return linksFrom(Object.values(files)[0]);
}

/** The links one sources.json value gives, or null when there is none. */
export function linksFrom(source: unknown): ContentLinks | null {
  if (source === undefined) {
    return null;
  }
  const parsed = SourcesSchema.safeParse(source);
  if (!parsed.success) {
    console.warn("content/sources.json is not the shape /admin expects");
    return null;
  }
  const { sheetId, docs } = parsed.data;
  return {
    sheet: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit`,
    docs: Object.entries(docs).flatMap(([page, id]) =>
      id
        ? [
            {
              page,
              url: `https://docs.google.com/document/d/${encodeURIComponent(id)}/edit`,
            },
          ]
        : []
    ),
    sync: SYNC_RUNS,
  };
}
