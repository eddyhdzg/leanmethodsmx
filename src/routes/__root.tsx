import montserratLatin from "@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2?url";
import nunitoSansLatin from "@fontsource-variable/nunito-sans/files/nunito-sans-latin-wght-normal.woff2?url";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  ScriptOnce,
  Scripts,
  useLocation,
} from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { PreFooter } from "@/components/layout/pre-footer";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { publicContact } from "@/content/contact";
import { usePageviewBeacon } from "@/hooks/use-pageview-beacon";
import { ACCENT_FONT_SCRIPT } from "@/lib/accent-font";
import { HTML_LANG } from "@/lib/i18n";
import { agentMeta } from "@/lib/seo/agent";
import { documentTitle, siteHead } from "@/lib/seo/head";
import { THEME_SCRIPT } from "@/lib/theme";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import appCss from "@/styles/app.css?url";

/** The body and UI fonts, fetched beside the stylesheet, not after it. */
function preloadFont(href: string): ComponentProps<"link"> {
  return {
    rel: "preload",
    href,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  };
}

/** Cloudflare Web Analytics, in production builds only (webAnalyticsToken). */
const BEACON = __CF_WEB_ANALYTICS_TOKEN__
  ? JSON.stringify({ token: __CF_WEB_ANALYTICS_TOKEN__ })
  : null;

const ADMIN_PATH = /^\/admin(?:\/|$)/u;

/**
 * The default title, which each route replaces with its own (pageHead). The
 * root is the only not-found boundary, so its match says when it renders
 * NotFound: the 404 gets its own title and a description, never the home's.
 */
function defaultHead(notFound: boolean | undefined) {
  if (!notFound) {
    return [{ title: m.home_title() }];
  }
  return [
    { title: documentTitle(m.not_found_title()) },
    { name: "description", content: m.not_found_body() },
  ];
}

// `/en` and below are a Spanish 404 in a build without English: without
// FEATURE_EN Paraglide compiles no English URL (src/i18n/url-patterns.ts).
export const Route = createRootRoute({
  head: ({ match }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#116498" },
      ...defaultHead(match._notFound),
      ...siteHead().meta,
      // How agents search the site (brief 03), on every page.
      ...agentMeta(getLocale()),
    ],
    scripts: siteHead().scripts,
    links: [
      { rel: "stylesheet", href: appCss },
      preloadFont(nunitoSansLatin),
      preloadFont(montserratLatin),
      { rel: "icon", href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      {
        rel: "icon",
        href: "/favicon-32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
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

/**
 * Every page, the 404 and the error page included, in the site's shell (skip
 * link, header, main closed by the navy call to action, footer); /admin
 * draws its own page (brief 05).
 * `suppressHydrationWarning` on <html>: THEME_SCRIPT may add `.dark`, and
 * ACCENT_FONT_SCRIPT its pending class, before React hydrates.
 */
function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  // /admin never loads the beacon: its pages are not traffic, and a magic
  // link's token sits in the address bar of /admin/entrar.
  const admin = useLocation({
    select: (location) => ADMIN_PATH.test(location.pathname),
  });
  return (
    <html lang={HTML_LANG[getLocale()]} suppressHydrationWarning>
      <head>
        <HeadContent />
        <ScriptOnce>{THEME_SCRIPT}</ScriptOnce>
        <ScriptOnce>{ACCENT_FONT_SCRIPT}</ScriptOnce>
        {BEACON && !admin ? (
          <script
            data-cf-beacon={BEACON}
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
          />
        ) : null}
      </head>
      <body>
        {admin ? children : <SiteShell>{children}</SiteShell>}
        <Scripts />
      </body>
    </html>
  );
}

function SiteShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <a
        className="font-ui bg-background text-foreground focus-visible:ring-ring sr-only z-50 rounded-md px-4 text-sm font-semibold focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:inline-flex focus-visible:min-h-11 focus-visible:items-center focus-visible:ring-3 focus-visible:outline-hidden"
        href="#contenido"
      >
        {m.skip_to_content()}
      </a>
      <div className="flex min-h-dvh flex-col">
        <Header />
        {/* A column whose page part grows, so a short page's spare height
            opens above the call to action, never between it and the
            footer; the page itself keeps an ordinary block. */}
        <main
          className="flex flex-1 flex-col outline-none"
          id="contenido"
          tabIndex={-1}
        >
          <div className="flex-1">{children}</div>
          <PreFooter />
        </main>
        {/* PUBLIC_CONTACT, never in the repo (src/content/contact.ts). */}
        <Footer contact={publicContact(HTML_LANG[getLocale()])} />
      </div>
    </>
  );
}
