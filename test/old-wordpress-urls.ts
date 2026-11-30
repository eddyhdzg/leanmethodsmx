/**
 * The old WordPress site's URLs and what each must answer, written out by
 * hand: the 24 <loc> paths of its sitemap (Nov 27 2026) and the WordPress
 * paths crawlers still ask for. It never reads src/lib/redirects.ts, so a row
 * dropped from the map fails a test instead of dropping its own check.
 * e2e/content.spec.ts walks it on the built Worker; src/lib/redirects.test.ts
 * holds the map to it.
 */

/**
 * Each <loc> as the sitemap listed it, with WordPress's slash, and the page it
 * must 301 to. `null`: the home page, which is still the home page.
 */
export const OLD_SITEMAP: Readonly<Record<string, string | null>> = {
  "/": null,
  "/que-programa-elegir/": "/entrenamiento/que-programa-elegir",
  "/mensaje-del-director/": "/quienes-somos#mensaje-del-director",
  "/que-programa-elegir/master-black-belt/": "/entrenamiento/master-black-belt",
  "/que-programa-elegir/champion/": "/entrenamiento/champion",
  "/que-programa-elegir/green-belt/": "/entrenamiento/green-belt",
  "/que-programa-elegir/black-belt/": "/entrenamiento/black-belt",
  "/planeacion-estrategica/": "/consultoria/planeacion-estrategica",
  "/contacto-2/": "/contacto",
  "/descargas/": "/entrenamiento",
  "/que-programa-elegir/yellow-belt/": "/entrenamiento/yellow-belt",
  "/programas-y-fechas-2/": "/entrenamiento/calendario",
  "/que-programa-elegir/upgrade/": "/entrenamiento/upgrade-black-belt",
  "/quienes-somos-3-2/": "/quienes-somos",
  "/suspension/": "/",
  "/quienes-somos/": "/quienes-somos",
  "/planeacion-estrategica-2/": "/consultoria/planeacion-estrategica",
  "/entrenamiento/": "/entrenamiento",
  "/fechas-greenbebelt/": "/entrenamiento/calendario",
  "/green-belt-detalle/": "/entrenamiento/green-belt",
  "/black-belt-detalle/": "/entrenamiento/black-belt",
  "/champion-detalle/": "/entrenamiento/champion",
  "/yellow-belt-detalle/": "/entrenamiento/yellow-belt",
  "/master-black-belt-detalle/": "/entrenamiento/master-black-belt",
};

/** Not in the sitemap, still asked for: admin, the feed, the old sitemaps. */
const WORDPRESS_PATHS: Readonly<Record<string, string>> = {
  "/wp-admin": "/",
  "/wp-admin/": "/",
  // Everything below it too, at any depth.
  "/wp-admin/post.php": "/",
  "/wp-admin/includes/a/b.php": "/",
  "/feed": "/",
  "/feed/": "/",
  "/wp-sitemap.xml": "/sitemap.xml",
  // The sitemap the old robots.txt named.
  "/?sitemap.xml": "/sitemap.xml",
};

/** A URL and its answer: a 301 to `to`, or a 200 with no Location (`null`). */
type OldUrl = readonly [from: string, to: string | null];

const TRAILING_SLASH = /\/$/u;

/**
 * Every URL to try: each sitemap path with its slash and without it, then the
 * WordPress paths. Without the slash, a path that is its own target
 * (/entrenamiento, /quienes-somos) is the page itself: a 301 there would loop.
 */
export const OLD_URLS: readonly OldUrl[] = [
  ...Object.entries(OLD_SITEMAP).flatMap(([loc, to]): OldUrl[] => {
    if (to === null) {
      return [[loc, null]];
    }
    const bare = loc.replace(TRAILING_SLASH, "");
    return [
      [loc, to],
      [bare, bare === to ? null : to],
    ];
  }),
  ...Object.entries(WORDPRESS_PATHS),
];
