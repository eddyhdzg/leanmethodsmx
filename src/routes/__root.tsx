import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import appCss from "@/styles/app.css?url";

// `/en` and below are a Spanish 404 until English ships: without FEATURE_EN
// Paraglide compiles no English URL (src/i18n/url-patterns.ts).
export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#116498" },
      // The default; each route sets its own.
      { title: m.home_title() },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  component: Outlet,
  notFoundComponent: NotFound,
  errorComponent: RouteError,
  shellComponent: RootDocument,
});

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={HTML_LANG[getLocale()]}>
      <head>
        <HeadContent />
      </head>
      <body>
        {/* The one <main>: pages render their content inside it. */}
        <main id="contenido">{children}</main>
        <Scripts />
      </body>
    </html>
  );
}
