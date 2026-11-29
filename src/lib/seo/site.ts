import type { Contact } from "@/content/schema";
import type { Site } from "@/lib/build-env";
import { isLocaleEnabled } from "@/lib/i18n";
import type { Locale } from "@/paraglide/runtime.js";
import { locales, localizeHref } from "@/paraglide/runtime.js";

/**
 * URLs every SEO surface shares: head tags, JSON-LD, sitemap, llms.txt and the
 * `.md` twins. Client safe: no content or Zod imports, so route heads can use
 * it without growing the page's JS.
 */

/** This build's site (vite.config.ts `define`). */
export const SITE: Site = __SITE__;

/** PUBLIC_CONTACT, or null while the repository variable is unset. */
export const CONTACT: Contact | null = __CONTACT__;

export const SITE_NAME = "Lean Methods México";

/** Spanish always, English with FEATURE_EN. */
export function enabledLocales(): Locale[] {
  return locales.filter(isLocaleEnabled);
}

/**
 * A base (Spanish) path in `locale`: `/` stays `/`, English is `/en/` and
 * `/en/...` (brief 02's urlPatterns translate the slugs).
 */
export function localizedPath(path: string, locale: Locale): string {
  return localizeHref(path, { locale });
}

export function absoluteUrl(path: string, site: Site = SITE): string {
  return `${site.url}${path}`;
}

/** `/` is `/index.md`, `/en/` is `/en/index.md`, `/contacto` is `/contacto.md`. */
export function markdownPath(urlPath: string): string {
  return urlPath.endsWith("/") ? `${urlPath}index.md` : `${urlPath}.md`;
}

/** The page's 1200x630 card, rendered at build by scripts/og-images.ts. */
export function ogImagePath(urlPath: string): string {
  const name = urlPath.endsWith("/") ? `${urlPath}index` : urlPath;
  return `/og${name}.png`;
}

/** `+52-81-...` as a WhatsApp click-to-chat link. */
export function whatsappUrl(telephone: string): string {
  return `https://wa.me/${telephone.replace(/\D/gu, "")}`;
}
