import handler from "@tanstack/react-start/server-entry";
import { redirectTarget } from "./lib/redirects";
import { paraglideMiddleware } from "./paraglide/server.js";

/**
 * The Worker entry (cloudflare.config.ts `entrypoint`). Static files answer
 * first; the Worker sees what they do not cover, plus `runWorkerFirst`: the
 * old WordPress URLs and `/`.
 *
 * Paraglide reads the locale from the URL (`/en/...` is English when
 * FEATURE_EN is on, everything else Spanish) and scopes it to this request.
 * The handler gets the request Paraglide was given, never its de-localized
 * copy: the router de-localizes the URL itself (`rewrite` in router.tsx), and
 * doing it twice redirect-loops `/en`.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const target = redirectTarget(url);
    if (target) {
      // A fixed site path from the map: nothing of the request goes into it.
      return new Response(null, { status: 301, headers: { location: target } });
    }
    if (url.pathname === "/") {
      // `/` runs the Worker only so `/?sitemap.xml` can redirect: serve the
      // prerendered page. While the build prerenders it, it does not exist
      // yet, so render it.
      const page = await env.ASSETS.fetch(request);
      if (page.status !== 404) {
        return page;
      }
    }
    return paraglideMiddleware(request, () => handler.fetch(request));
  },
};
