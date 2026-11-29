import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { safeParseServerEnv } from "@/server/env";
import { checkHealth } from "@/server/health";

const NO_STORE = { "cache-control": "no-store" };

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const parsed = safeParseServerEnv(env);
        if (!parsed.success) {
          // A broken env is a degraded Worker, not a crash: say so in JSON.
          return Response.json(
            { status: "degraded", env: "invalid" },
            { status: 503, headers: NO_STORE }
          );
        }
        const health = await checkHealth(parsed.data);
        return Response.json(health, {
          status: health.status === "ok" ? 200 : 503,
          headers: NO_STORE,
        });
      },
    },
  },
});
