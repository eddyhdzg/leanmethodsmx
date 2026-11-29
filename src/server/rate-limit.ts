import type { ServerEnv } from "./env";

/**
 * A route's rate limit, run first: before Turnstile and before any body is
 * read, so a request it refuses costs nothing else. The key is the client
 * IP (`cf-connecting-ip`) plus `route`, so each route has its own budget.
 * Returns the answer that refuses the request, or `null` to go on.
 *
 * Without the binding it logs, and production fails closed with a 503
 * rather than run unlimited; a preview and `pnpm dev` (which runs as
 * DEPLOY_ENV=production) go on. A `limit()` that throws is logged and lets
 * the request on: refusing there would lock everyone out, and stop every
 * release at the canary smoke, over a runtime fault the route's own guards
 * (Turnstile) still cover.
 *
 * Cloudflare counts per location and approximately (counts sync in the
 * background), so a live burst can pass the limit before its first 429.
 */
export async function limitFirst(
  binding: RateLimit | undefined,
  request: Request,
  route: string,
  deployEnv: ServerEnv["DEPLOY_ENV"]
): Promise<Response | null> {
  if (!binding) {
    console.error("rate limiter missing", route);
    return deployEnv === "production" && !import.meta.env.DEV
      ? Response.json({ error: "rate-limiter-unavailable" }, { status: 503 })
      : null;
  }
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  try {
    const { success } = await binding.limit({ key: `${route}:${ip}` });
    return success
      ? null
      : Response.json(
          { error: "rate-limited" },
          { status: 429, headers: { "retry-after": "60" } }
        );
  } catch (error) {
    console.error("rate limiter failed", route, String(error));
    return null;
  }
}
