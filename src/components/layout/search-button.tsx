import { SearchIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

/**
 * Opens the search palette: search-launcher.tsx listens for clicks on every
 * `data-command-trigger`, ahead of React, so the palette opens and then
 * `onClick` runs (the mobile menu's closes the menu).
 */
export function SearchButton({
  className,
  onClick,
  withLabel = false,
}: Readonly<{
  className?: string;
  onClick?: () => void;
  withLabel?: boolean;
}>) {
  return (
    <button
      aria-haspopup="dialog"
      className={cn(
        buttonVariants({
          variant: "ghost",
          size: withLabel ? "default" : "icon",
        }),
        className
      )}
      data-command-trigger=""
      onClick={onClick}
      type="button"
    >
      <SearchIcon aria-hidden />
      <span className={cn(!withLabel && "sr-only")}>{m.search_open()}</span>
    </button>
  );
}
