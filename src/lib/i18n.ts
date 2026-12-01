import type { Locale } from "@/paraglide/runtime.js";
import { baseLocale } from "@/paraglide/runtime.js";

/** BCP 47 tag for `<html lang>` and hreflang. The site speaks Mexican Spanish. */
export const HTML_LANG = {
  es: "es-MX",
  en: "en",
} satisfies Record<Locale, string>;

/** English is served only with FEATURE_EN (on in production and previews
 * since M3): the hreflang, sitemap and agent-file entries follow it, as
 * Paraglide's URLs do. */
export function isLocaleEnabled(locale: Locale): boolean {
  return locale === baseLocale || __FEATURE_EN__;
}
