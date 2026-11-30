import { searchIndexes } from "virtual:search-index";
import { createFileRoute } from "@tanstack/react-router";
import { getLocale } from "@/paraglide/runtime.js";
import { answerSearch } from "@/server/agent-search";

export const Route = createFileRoute("/.well-known/search")({
  server: {
    handlers: {
      // ANY, since Start has no QUERY key; GET and HEAD come here as well.
      ANY: ({ request }) =>
        answerSearch(request, searchIndexes[getLocale()] ?? searchIndexes.es),
    },
  },
});
