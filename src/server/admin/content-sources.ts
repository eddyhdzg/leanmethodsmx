import { z } from "zod";
import { SourcesSchema } from "@/content/schema";

/**
 * The Contenido card: a link to each page's Google Doc and to the programs
 * and dates Sheet, from content/sources.json. Every page in `docs` is listed,
 * so a Doc nobody has created yet (its id still null) shows as pending
 * instead of going missing from the card.
 *
 * A glob, so a file it cannot find hides the card (null) rather than failing
 * the build; dashboard.test.ts pins that it finds the real one.
 */
const files = import.meta.glob<unknown>("/content/sources.json", {
  eager: true,
  import: "default",
});

// The two fields the card reads, as the build validates them: a doc id is a
// Google id or null, never "".
const CardSchema = z.object({
  sheetId: SourcesSchema.shape.sheetId,
  docs: SourcesSchema.shape.docs,
});

const SYNC_RUNS =
  "https://github.com/eddyhdzg/leanmethodsmx/actions/workflows/sync-content.yml";

const docUrl = (id: string) =>
  `https://docs.google.com/document/d/${encodeURIComponent(id)}/edit`;

export interface ContentLinks {
  /** Every page key of `docs`, in file order; `url` is null until its Doc
   * exists. */
  docs: { page: string; url: string | null }[];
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
  const parsed = CardSchema.safeParse(source);
  if (!parsed.success) {
    console.warn("content/sources.json is not the shape /admin expects");
    return null;
  }
  const { sheetId, docs } = parsed.data;
  return {
    sheet: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit`,
    docs: Object.entries(docs).map(([page, id]) => ({
      page,
      url: id === null ? null : docUrl(id),
    })),
    sync: SYNC_RUNS,
  };
}
