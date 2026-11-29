import { env, waitUntil } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { safeParseServerEnv } from "@/server/env";
import { handlePageview } from "@/server/pageview";

export const Route = createFileRoute("/api/pv")({
  server: {
    handlers: {
      // Always 204, even with a broken env: the page never waits on this.
      POST: ({ request }) => {
        const parsed = safeParseServerEnv(env);
        return handlePageview(
          request,
          parsed.success ? parsed.data : null,
          waitUntil
        );
      },
    },
  },
});
