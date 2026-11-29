import { SearchIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

/**
 * Opens the search palette (brief 03), which finds every trigger by the
 * `data-command-trigger` attribute. Until it lands, the button does nothing.
 */
export function SearchButton({
  className,
  withLabel = false,
}: Readonly<{ className?: string; withLabel?: boolean }>) {
  return (
    <button
      className={cn(
        buttonVariants({
          variant: "ghost",
          size: withLabel ? "default" : "icon",
        }),
        className
      )}
      data-command-trigger=""
      type="button"
    >
      <SearchIcon aria-hidden />
      <span className={cn(!withLabel && "sr-only")}>{m.search_open()}</span>
    </button>
  );
}
