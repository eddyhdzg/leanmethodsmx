import handler from "@tanstack/react-start/server-entry";
import { englishOffPath } from "./lib/i18n";
import { paraglideMiddleware } from "./paraglide/server.js";

/**
 * The Worker entry (cloudflare.config.ts `entrypoint`). Paraglide reads the
 * locale from the URL (`/en/...` is English, everything else Spanish) and
 * scopes it to this request.
 *
 * The handler gets the request Paraglide was given, never its de-localized
 * copy: the router de-localizes the URL itself (`rewrite` in router.tsx), and
 * doing it twice redirect-loops `/en`.
 */
export default {
  fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const spanish404 = englishOffPath(url.pathname);
    if (spanish404) {
      url.pathname = spanish404;
    }
    const routed = spanish404 ? new Request(url, request) : request;
    return paraglideMiddleware(routed, () => handler.fetch(routed));
  },
};
