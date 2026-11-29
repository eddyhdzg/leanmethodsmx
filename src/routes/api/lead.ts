import { env, waitUntil } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { safeParseServerEnv } from "@/server/env";
import { handleLeadRequest } from "@/server/leads";

export const Route = createFileRoute("/api/lead")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = safeParseServerEnv(env);
        if (!parsed.success) {
          console.error(
            JSON.stringify({
              event: "lead.env_invalid",
              error: parsed.error.message,
            })
          );
          return Response.json(
            { ok: false, error: "unavailable" },
            { status: 503, headers: { "cache-control": "no-store" } }
          );
        }
        return await handleLeadRequest(request, parsed.data, {
          siteKey: import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || null,
          waitUntil,
        });
      },
    },
  },
});
