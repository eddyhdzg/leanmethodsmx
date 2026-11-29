import montserratLatin from "@fontsource-variable/montserrat/files/montserrat-latin-wght-normal.woff2?url";
import nunitoSansLatin from "@fontsource-variable/nunito-sans/files/nunito-sans-latin-wght-normal.woff2?url";
import {
  createRootRoute,
  HeadContent,
  notFound,
  Outlet,
  ScriptOnce,
  Scripts,
} from "@tanstack/react-router";
import type { ComponentProps, ReactNode } from "react";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { HTML_LANG, isLocaleEnabled } from "@/lib/i18n";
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
      // The default; each route sets its own.
      { title: m.home_title() },
    ],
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
  component: Outlet,
  notFoundComponent: NotFound,
  errorComponent: RouteError,
  shellComponent: RootDocument,
});

/**
 * Every page, the 404 and the error page included: skip link, header, main,
 * footer. `suppressHydrationWarning` on <html>: THEME_SCRIPT may add `.dark`
 * before React hydrates.
 */
function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang={HTML_LANG[getLocale()]} suppressHydrationWarning>
      <head>
        <HeadContent />
        <ScriptOnce>{THEME_SCRIPT}</ScriptOnce>
      </head>
      <body>
        <a
          className="font-ui bg-background text-foreground focus-visible:ring-ring/50 sr-only z-50 rounded-md px-4 text-sm font-semibold outline-none focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:inline-flex focus-visible:min-h-11 focus-visible:items-center focus-visible:ring-3"
          href="#contenido"
        >
          {m.skip_to_content()}
        </a>
        <div className="flex min-h-dvh flex-col">
          <Header />
          <main className="flex-1 outline-none" id="contenido" tabIndex={-1}>
            {children}
          </main>
          {/* The contact block arrives with brief 02 (content/contact.json). */}
          <Footer contact={null} />
        </div>
        <Scripts />
      </body>
    </html>
  );
}
