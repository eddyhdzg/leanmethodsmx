import type { Locale } from "@/paraglide/runtime.js";

/** BCP 47 tag for `<html lang>` and hreflang. The site speaks Mexican Spanish. */
export const HTML_LANG = {
  es: "es-MX",
  en: "en",
} satisfies Record<Locale, string>;
