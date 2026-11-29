import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { usePageviewBeacon } from "@/hooks/use-pageview-beacon";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import appCss from "@/styles/app.css?url";

/** Cloudflare Web Analytics, in production builds only (webAnalyticsToken). */
const BEACON = __CF_WEB_ANALYTICS_TOKEN__
  ? JSON.stringify({ token: __CF_WEB_ANALYTICS_TOKEN__ })
  : null;

const ADMIN_PATH = /^\/admin(?:\/|$)/u;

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
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RouteError,
  shellComponent: RootDocument,
});

function RootComponent() {
  usePageviewBeacon();
  return <Outlet />;
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  // /admin never loads the beacon: its pages are not traffic, and a magic
  // link's token sits in the address bar of /admin/entrar.
  const admin = useLocation({
    select: (location) => ADMIN_PATH.test(location.pathname),
  });
  return (
    <html lang={HTML_LANG[getLocale()]}>
      <head>
        <HeadContent />
        {BEACON && !admin ? (
          <script
            data-cf-beacon={BEACON}
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
          />
        ) : null}
      </head>
      <body>
        {/* The one <main>: pages render their content inside it. */}
        <main id="contenido">{children}</main>
        <Scripts />
      </body>
    </html>
  );
}
