import { useRouterState } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale, localizeHref } from "@/paraglide/runtime.js";

/**
 * The same page in the other language. Rendered only with FEATURE_EN; the
 * localized slugs come from Paraglide's URL patterns (brief 02). A full page
 * load, not a client navigation: the locale is read from the URL.
 */
export function LanguageSwitch({
  className,
  withLabel = false,
}: Readonly<{ className?: string; withLabel?: boolean }>) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const locale = getLocale() === "es" ? "en" : "es";
  return (
    <a
      aria-label={withLabel ? undefined : m.language_switch()}
      className={cn(
        buttonVariants({
          variant: "ghost",
          size: withLabel ? "default" : "icon",
        }),
        className
      )}
      href={localizeHref(pathname, { locale })}
      hrefLang={locale}
      lang={locale}
    >
      {withLabel ? m.language_switch() : locale.toUpperCase()}
    </a>
  );
}
