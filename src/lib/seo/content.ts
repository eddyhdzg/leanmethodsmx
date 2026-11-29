import { contentPages } from "@/content/bundled";
import type { Page } from "@/content/schema";
import { isLocaleEnabled } from "@/lib/i18n";

/**
 * The pages the agent files and the sitemap list: `content/` as the build
 * validated it (src/content/bundled.ts). Server only: the content layer
 * parses with Zod, which must stay out of the client bundle.
 */

/** Every public page in an enabled locale. Never /admin or /api. */
export function publicPages(): Page[] {
  return contentPages().filter((page) => isLocaleEnabled(page.locale));
}
