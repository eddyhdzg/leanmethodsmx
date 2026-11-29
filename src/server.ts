import { env as workerEnv } from "cloudflare:workers";
import handler from "@tanstack/react-start/server-entry";
import { englishOffPath } from "./lib/i18n";
import { agentResponse, withIndexing } from "./lib/seo/agent-files";
import { SITE } from "./lib/seo/site";
import { paraglideMiddleware } from "./paraglide/server.js";
import { runScheduledRetry } from "./server/leads";

/**
 * The Worker entry (cloudflare.config.ts `entrypoint`). Paraglide reads the
 * locale from the URL (`/en/...` is English, everything else Spanish) and
 * scopes it to this request.
 *
 * The handler gets the request Paraglide was given, never its de-localized
 * copy: the router de-localizes the URL itself (`rewrite` in router.tsx), and
 * doing it twice redirect-loops `/en`.
 *
 * Agent files (robots.txt, sitemap.xml, llms*.txt, `.md` twins) answer before
 * the router. On a preview every response also carries `X-Robots-Tag:
 * noindex, nofollow`; static assets get it from the build's `_headers`.
 *
 * `scheduled` is the lead retry cron, declared for production only
 * (cloudflare.config.ts); it also exits unless DEPLOY_ENV is production.
 */
function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const spanish404 = englishOffPath(url.pathname);
  if (spanish404) {
    url.pathname = spanish404;
  }
  const routed = spanish404 ? new Request(url, request) : request;
  return paraglideMiddleware(routed, () => handler.fetch(routed));
}

export default {
  async fetch(request: Request): Promise<Response> {
    // A preview build (PR_NUMBER) or a Worker running as DEPLOY_ENV=preview.
    const preview = !SITE.indexable || workerEnv.DEPLOY_ENV === "preview";
    return withIndexing(
      agentResponse(request) ?? (await route(request)),
      preview
    );
  },
  scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledRetry(env));
  },
};
