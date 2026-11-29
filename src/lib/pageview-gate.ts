/**
 * What the first-party pageview beacon keeps (src/server/pageview.ts), as
 * pure functions: which requests count, and the few fields a row stores.
 * Mirrors eddyhdzg's apps/web/src/api-routes/pageview.ts.
 */

/** The visitor id: random, first-party, stored only as a truncated hash. */
export const VISITOR_COOKIE = "pv_vid";

/** Set on a browser whose admin session opened /admin: its views are the
 * owners' own and stay out of the stats. */
export const OWNER_COOKIE = "pv_owner";

/** One year, in seconds. */
export const COOKIE_MAX_AGE = 31_536_000;

const MAX_LENGTH = 512;

const BOT_UA =
  /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|curl|wget|python|httpclient|leanmethodsmx-smoke/iu;

// /admin and anything under it, in either locale. Never /administracion.
const ADMIN_PATH = /^(?:\/en)?\/admin(?:\/|$)/u;

const ENGLISH_PATH = /^\/en(?:\/|$)/u;

const VISITOR_ID = /^[\w-]{8,64}$/u;

const QUERY_OR_HASH = /[?#]/u;

const WWW = /^www\./u;

/** A cookie's value from a Cookie header, or null. */
export function readCookie(header: string | null, name: string): string | null {
  for (const pair of (header ?? "").split(";")) {
    const [key, ...value] = pair.trim().split("=");
    if (key === name) {
      return value.join("=");
    }
  }
  return null;
}

/** The visitor id the browser already has, if it is one we minted. */
export function visitorId(cookieHeader: string | null): string | null {
  const value = readCookie(cookieHeader, VISITOR_COOKIE);
  return value && VISITOR_ID.test(value) ? value : null;
}

/** No user agent, or one that names itself a crawler, a monitor or a tool. */
export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT_UA.test(userAgent);
}

/** The path a view is stored under, or null when it is not one to count:
 * not a site path, or /admin. Query and hash never reach the database. */
export function pageviewPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) {
    return null;
  }
  if (value.startsWith("//")) {
    return null;
  }
  const path = (value.split(QUERY_OR_HASH)[0] ?? "/").slice(0, MAX_LENGTH);
  return ADMIN_PATH.test(path) ? null : path;
}

/** The locale a path is served in: `/en` and below is English. */
export function pageviewLocale(path: string): "es" | "en" {
  return ENGLISH_PATH.test(path) ? "en" : "es";
}

/** The referring host, or null for none, a malformed one, or our own. */
export function referrerHost(value: unknown, ownHost: string): string | null {
  if (typeof value !== "string" || value.length === 0) {
    return null;
  }
  try {
    const host = new URL(value).hostname.replace(WWW, "");
    return host && host !== ownHost ? host.slice(0, MAX_LENGTH) : null;
  } catch {
    return null;
  }
}
