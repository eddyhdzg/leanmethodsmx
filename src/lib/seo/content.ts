import { homePage } from "@/content/fixtures";
import type { Page } from "@/content/schema";
import { isLocaleEnabled } from "@/lib/i18n";

/**
 * The pages the agent files and the sitemap list. Server only: the content
 * layer parses with Zod, which must stay out of the client bundle.
 *
 * ponytail: the M0 fixture until brief 02's loader lands; swap `PAGES` for it.
 */
const PAGES: Page[] = [homePage];

/** Every public page in an enabled locale, Spanish first. */
export function publicPages(): Page[] {
  return PAGES.filter((page) => isLocaleEnabled(page.locale));
}
