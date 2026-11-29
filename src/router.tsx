import { createRouter } from "@tanstack/react-router";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { deLocalizeUrl, localizeUrl } from "@/paraglide/runtime.js";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: "intent",
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
    // `/en/...` matches the same routes as `/...`; links keep the locale.
    rewrite: {
      input: ({ url }) => deLocalizeUrl(url),
      output: ({ url }) => localizeUrl(url),
    },
  });
}
