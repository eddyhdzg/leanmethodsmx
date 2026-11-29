import { greenBelt, greenBeltNov2024, homePage } from "./fixtures.ts";

/**
 * The content build steps read: the search index (brief 03,
 * scripts/build-search-index.ts).
 *
 * ponytail: the M0 fixtures until brief 02 lands. Brief 02 replaces this
 * file with its reader of `content/**` (same export, more fields), and the
 * index picks those pages up with no change on the search side.
 */
export function readContent() {
  return {
    pages: [homePage],
    programs: [greenBelt],
    cohorts: [greenBeltNov2024],
  };
}
