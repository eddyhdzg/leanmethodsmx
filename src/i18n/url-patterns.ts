import type { FileRoutesByTo } from "../routeTree.gen";

/**
 * Localized URLs. Spanish is the base locale and owns the route files
 * (`/entrenamiento/green-belt`); English is the same route under `/en` with
 * translated slugs (`/en/training/green-belt`). Paraglide compiles these
 * patterns into its runtime (project.inlang/paraglide.config.ts), and the
 * router's `rewrite` maps every URL through them (src/router.tsx).
 *
 * project.inlang/paraglide.config.ts loads this file outside Vite, so it
 * imports nothing but types.
 */

/** Routes that are not pages, never localized: the API, /admin, agents. */
type NotAPage = `/api${string}` | `/admin${string}` | `/.well-known${string}`;

/** Every public page, as its Spanish route path. */
export type PagePath = Exclude<keyof FileRoutesByTo, NotAPage>;

/**
 * The English slug of every page. Typed by the route tree: a page left out,
 * or one whose route is gone, fails `pnpm typecheck`.
 */
export const ENGLISH_PATHS = {
  "/": "/",
  "/consultoria": "/consulting",
  "/consultoria/planeacion-estrategica": "/consulting/strategic-planning",
  "/entrenamiento": "/training",
  "/entrenamiento/que-programa-elegir": "/training/choose-a-program",
  "/entrenamiento/champion": "/training/champion",
  "/entrenamiento/yellow-belt": "/training/yellow-belt",
  "/entrenamiento/green-belt": "/training/green-belt",
  "/entrenamiento/black-belt": "/training/black-belt",
  "/entrenamiento/master-black-belt": "/training/master-black-belt",
  "/entrenamiento/upgrade-black-belt": "/training/black-belt-upgrade",
  "/entrenamiento/calendario": "/training/schedule",
  "/quienes-somos": "/about",
  "/contacto": "/contact",
  "/aviso-de-privacidad": "/privacy",
} satisfies Record<PagePath, string>;

/** Whether `path` is a page's Spanish route path, as a content link names it. */
export function isPagePath(path: string): path is PagePath {
  return Object.hasOwn(ENGLISH_PATHS, path);
}

interface UrlPattern {
  localized: ["es" | "en", string][];
  pattern: string;
}

// Path-only patterns match on any host (workers.dev, previews, localhost,
// M4's domain) and take Paraglide's fast path. The catch-all goes last and,
// inside it, the prefixed English pattern before the Spanish one it overlaps.
const ANY_PATH = "/:path(.*)?";

/** `/en` + the English slug, with no trailing slash (`/en` for home). */
function english(path: string): string {
  return path === "/" ? "/en" : `/en${path}`;
}

/** The English URL of a Spanish page path, or `null` if it is not a page. */
export function englishPath(spanish: string): string | null {
  const translated = Object.entries(ENGLISH_PATHS).find(
    ([path]) => path === spanish
  )?.[1];
  return translated === undefined ? null : english(translated);
}

/**
 * The patterns Paraglide compiles. With English off there is no English URL
 * at all: `/en/...` is a Spanish path that matches no route, so the server
 * and the hydrated page both show the Spanish 404, with links that work.
 */
export function urlPatterns(englishOn: boolean): UrlPattern[] {
  if (!englishOn) {
    return [{ pattern: ANY_PATH, localized: [["es", ANY_PATH]] }];
  }
  const pages = Object.entries(ENGLISH_PATHS).map(
    ([spanish, translated]): UrlPattern => ({
      pattern: spanish,
      localized: [
        ["en", english(translated)],
        ["es", spanish],
      ],
    })
  );
  // Anything else is a 404: under /en it stays English, elsewhere Spanish.
  const rest: UrlPattern = {
    pattern: ANY_PATH,
    localized: [
      ["en", `/en${ANY_PATH}`],
      ["es", ANY_PATH],
    ],
  };
  return [...pages, rest];
}
