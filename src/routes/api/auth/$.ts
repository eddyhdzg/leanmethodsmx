import { env, waitUntil } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { handleAuthRequest } from "@/server/auth";
import { safeParseServerEnv } from "@/server/env";

// The widget renders only when the build has a site key; then every
// magic-link request must carry a valid Turnstile token.
const turnstile = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);

async function serve(request: Request): Promise<Response> {
  const parsed = safeParseServerEnv(env);
  if (!parsed.success) {
    return Response.json({ error: "env-invalid" }, { status: 503 });
  }
  return await handleAuthRequest(request, parsed.data, {
    turnstile,
    waitUntil,
  });
}

// Better Auth's catch-all, same origin as every page. src/server/auth.ts
// guards the magic-link endpoints before Better Auth sees them.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => serve(request),
      POST: ({ request }) => serve(request),
    },
  },
});
