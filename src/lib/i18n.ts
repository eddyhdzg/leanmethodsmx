import type { Locale } from "@/paraglide/runtime.js";
import { baseLocale } from "@/paraglide/runtime.js";

/** BCP 47 tag for `<html lang>` and hreflang. The site speaks Mexican Spanish. */
export const HTML_LANG = {
  es: "es-MX",
  en: "en",
} satisfies Record<Locale, string>;

/** English is served only with FEATURE_EN (M3). */
export function isLocaleEnabled(locale: Locale): boolean {
  return locale === baseLocale || __FEATURE_EN__;
}

const ENGLISH_PATH = /^\/en(?:\/|$)/u;

/**
 * While English is off, every `/en` path, `/en/api/...` included, is answered
 * as this Spanish path: no route matches it, so the visitor gets the Spanish
 * 404 page with `lang="es-MX"` and links that work.
 */
export function englishOffPath(pathname: string): string | null {
  return !__FEATURE_EN__ && ENGLISH_PATH.test(pathname)
    ? "/__ingles-no-disponible"
    : null;
}
