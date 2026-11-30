import { useRouterState } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale, localizeHref } from "@/paraglide/runtime.js";

/**
 * The same page in the other language, between search and the theme (brief
 * 08). Spanish first: `/` is always Spanish, and nothing reads the
 * browser's language. With English on (FEATURE_EN) it is a link to the
 * page's translated slug (brief 02's URL patterns), in the prerendered
 * HTML, so it works before hydration: a full page load, the locale read
 * from the URL. With English off, the same control, muted and inert: a
 * button marked `aria-disabled` (not `disabled`, which would drop it from
 * the tab order) named "English, coming soon" ("EN, English, coming soon"
 * where it shows "EN"), never a link to `/en`, a 404 until then.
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
        className={cn(
          look,
          "text-muted-foreground hover:text-muted-foreground cursor-not-allowed hover:bg-transparent dark:hover:bg-transparent",
          className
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
    >
      {label}
    </a>
  );
}
