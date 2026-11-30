import { MoonIcon, SunIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { isDarkTheme, setDarkTheme, subscribeTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

/** The server, and the prerendered HTML, are always light. */
function lightOnServer() {
  return false;
}

function toggleTheme() {
  setDarkTheme(!isDarkTheme());
}

/**
 * A pressed/unpressed "Dark theme" button. The icon follows the `.dark` class
 * in CSS, so it is right on the first paint, before React hydrates.
 */
export function ThemeToggle({
  className,
  withLabel = false,
}: Readonly<{ className?: string; withLabel?: boolean }>) {
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, lightOnServer);
  return (
    <button
      aria-pressed={dark}
      className={cn(
        buttonVariants({
          variant: "ghost",
          size: withLabel ? "default" : "icon",
        }),
        className
      )}
      onClick={toggleTheme}
      type="button"
    >
      <MoonIcon aria-hidden className="dark:hidden" />
      <SunIcon aria-hidden className="hidden dark:block" />
      <span className={cn(!withLabel && "sr-only")}>{m.theme_dark()}</span>
    </button>
  );
}
