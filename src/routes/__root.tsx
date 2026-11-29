import {
  createRootRoute,
  HeadContent,
  notFound,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { HTML_LANG, isLocaleEnabled } from "@/lib/i18n";
import { siteHead } from "@/lib/seo/head";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import appCss from "@/styles/app.css?url";

export const Route = createRootRoute({
  beforeLoad: () => {
    // `/en` and below answer 404 until English ships (FEATURE_EN).
    if (!isLocaleEnabled(getLocale())) {
      throw notFound();
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#116498" },
      // The default; each route sets its own (pageHead).
      { title: m.home_title() },
      ...siteHead().meta,
    ],
    scripts: siteHead().scripts,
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
        {children}
        <Scripts />
      </body>
    </html>
  );
}
