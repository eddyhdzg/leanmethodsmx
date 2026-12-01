import { useRouterState } from "@tanstack/react-router";
import type { MouseEvent } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale, localizeHref } from "@/paraglide/runtime.js";

/**
 * The section in view stays in view: a section's anchor is the same in both
 * languages (content/sources.json), so the hash goes along. Set on the
 * click, not in the HTML: the prerender never sees a hash.
 */
function keepHash(event: MouseEvent<HTMLAnchorElement>) {
  event.currentTarget.hash = window.location.hash;
}

/**
 * The same page in the other language: in the header between search and
 * the theme (brief 08), in the mobile menu and in the footer, labeled.
 * Spanish first: `/` is always Spanish, and nothing reads the browser's
 * language. With English on (FEATURE_EN) it is a link to the page's
 * translated slug (brief 02's URL patterns), in the prerendered HTML, so
 * it works before hydration: a full page load, the locale read from the
 * URL. With English off, the same control, muted and inert: a button
 * marked `aria-disabled` (not `disabled`, which would drop it from the tab
 * order) named "English, coming soon" ("EN, English, coming soon" where it
 * shows "EN"), never a link to `/en`, a 404 then.
 */
export function LanguageSwitch({
  className,
  withLabel = false,
}: Readonly<{ className?: string; withLabel?: boolean }>) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const locale = getLocale() === "es" ? "en" : "es";
  const label = withLabel ? m.language_switch() : locale.toUpperCase();
  const look = buttonVariants({
    variant: "ghost",
    size: withLabel ? "default" : "icon",
  });
  if (!__FEATURE_EN__) {
    return (
      <button
        aria-disabled="true"
        // The visible label first ("EN" or "English"), as axe asks of a name.
        aria-label={
          withLabel ? m.language_switch_soon() : m.language_switch_soon_short()
        }
        // Muted over the caller's colors too (the footer's are a link's).
        className={cn(
          look,
          className,
          "text-muted-foreground hover:text-muted-foreground cursor-not-allowed hover:bg-transparent dark:hover:bg-transparent"
        )}
        lang={locale}
        type="button"
      >
        {label}
      </button>
    );
  }
  return (
    <a
      // "EN, English": the visible label first, as axe asks of a name.
      aria-label={withLabel ? undefined : m.language_switch_short()}
      className={cn(look, className)}
      href={localizeHref(pathname, { locale })}
      hrefLang={locale}
      lang={locale}
      onClick={keepHash}
    >
      {label}
    </a>
  );
}
