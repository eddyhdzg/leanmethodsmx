/**
 * Every URL the old WordPress site published (its sitemap, Nov 27 2026), and
 * the page that replaces it. src/server.ts answers each with a 301 in one hop,
 * with or without the trailing slash WordPress used.
 *
 * cloudflare.config.ts and the smoke script load this file outside Vite, so
 * it imports nothing.
 */
const OLD_PAGES: Readonly<Record<string, string>> = {
  "/que-programa-elegir": "/entrenamiento/que-programa-elegir",
  "/que-programa-elegir/champion": "/entrenamiento/champion",
  "/que-programa-elegir/yellow-belt": "/entrenamiento/yellow-belt",
  "/que-programa-elegir/green-belt": "/entrenamiento/green-belt",
  "/que-programa-elegir/black-belt": "/entrenamiento/black-belt",
  "/que-programa-elegir/master-black-belt": "/entrenamiento/master-black-belt",
  "/que-programa-elegir/upgrade": "/entrenamiento/upgrade-black-belt",
  "/champion-detalle": "/entrenamiento/champion",
  "/yellow-belt-detalle": "/entrenamiento/yellow-belt",
  "/green-belt-detalle": "/entrenamiento/green-belt",
  "/black-belt-detalle": "/entrenamiento/black-belt",
  "/master-black-belt-detalle": "/entrenamiento/master-black-belt",
  "/fechas-greenbebelt": "/entrenamiento/calendario",
  "/programas-y-fechas-2": "/entrenamiento/calendario",
  "/descargas": "/entrenamiento",
  "/planeacion-estrategica": "/consultoria/planeacion-estrategica",
  "/planeacion-estrategica-2": "/consultoria/planeacion-estrategica",
  "/quienes-somos-3-2": "/quienes-somos",
  "/mensaje-del-director": "/quienes-somos#mensaje-del-director",
  "/contacto-2": "/contacto",
  "/suspension": "/",
  "/feed": "/",
  // The old sitemap (robots.txt pointed at /?sitemap.xml, handled below).
  "/wp-sitemap.xml": "/sitemap.xml",
};

/** Old URLs whose new page keeps the same path, minus the slash. */
const SAME_PATH = new Set(["/entrenamiento", "/quienes-somos"]);

/** WordPress admin and login, and everything below it. */
const WP_ADMIN = /^\/wp-admin(?:\/|$)/u;
const TRAILING_SLASHES = /\/+$/u;

/**
 * Where an old URL now lives, or `null` for every other request. Only the
 * path counts, except the old robots.txt's `/?sitemap.xml`.
 */
export function redirectTarget(url: URL): string | null {
  if (url.pathname === "/") {
    return url.search === "?sitemap.xml" ? "/sitemap.xml" : null;
  }
  if (WP_ADMIN.test(url.pathname)) {
    return "/";
  }
  const slashless = url.pathname.replace(TRAILING_SLASHES, "");
  const target = OLD_PAGES[slashless];
  if (target) {
    return target;
  }
  return slashless !== url.pathname && SAME_PATH.has(slashless)
    ? slashless
    : null;
}

/** Every old URL with the target it must 301 to, for tests and the smoke. */
export function oldUrls(): [string, string][] {
  return [
    ...Object.entries(OLD_PAGES).flatMap(
      ([path, target]): [string, string][] => [
        [`${path}/`, target],
        [path, target],
      ]
    ),
    ["/entrenamiento/", "/entrenamiento"],
    ["/quienes-somos/", "/quienes-somos"],
    ["/wp-admin", "/"],
    ["/wp-admin/", "/"],
    ["/?sitemap.xml", "/sitemap.xml"],
  ];
}

/**
 * The paths the Worker must see before the static files (`runWorkerFirst`):
 * every old URL, `/wp-admin` and below, and `/` (for `/?sitemap.xml`).
 */
export function workerFirstPaths(): string[] {
  const paths = oldUrls()
    .map(([from]) => from.split("?")[0] ?? from)
    // `/wp-admin/*` covers these; the config rejects a redundant rule.
    .filter((path) => !path.startsWith("/wp-admin/"));
  return [...new Set([...paths, "/wp-admin/*"])];
}
