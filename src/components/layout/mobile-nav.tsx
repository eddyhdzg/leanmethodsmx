import { Link } from "@tanstack/react-router";
import type { RefObject } from "react";
import { useCallback } from "react";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { m } from "@/paraglide/messages.js";
import { LanguageSwitch } from "./language-switch";
import { NAV_LINKS } from "./nav-links";
import { SearchButton } from "./search-button";
import { ThemeToggle } from "./theme-toggle";

/**
 * The menu below 1024 px, loaded on the first tap of the hamburger
 * (header.tsx). Base UI's Dialog traps focus, closes on Esc and hands focus
 * back to the hamburger (`finalFocus`); a link tap or any navigation closes it.
 */
export function MobileNav({
  finalFocus,
  onOpenChange,
  open,
}: Readonly<{
  finalFocus: RefObject<HTMLButtonElement | null>;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}>) {
  // A tap on the page already shown navigates nowhere, so close on the tap
  // itself; the header still closes the menu on any other navigation.
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent finalFocus={finalFocus} side="right">
        <SheetHeader>
          <SheetTitle className="font-ui">{m.nav_menu()}</SheetTitle>
        </SheetHeader>
        <nav aria-label={m.nav_label()} className="px-2">
          <ul className="flex flex-col">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  className="font-ui hover:bg-muted focus-visible:ring-ring aria-[current=page]:text-primary flex min-h-12 items-center rounded-md px-3 text-lg font-medium outline-none focus-visible:ring-3 aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
                  onClick={close}
                  to={link.to}
                >
                  {link.label()}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Separator />
        <div className="flex flex-col gap-1 px-2">
          {/* The menu closes and the palette opens in its place. */}
          <SearchButton className="justify-start" onClick={close} withLabel />
          {__FEATURE_EN__ ? (
            <LanguageSwitch className="justify-start" withLabel />
          ) : null}
          <ThemeToggle className="justify-start" withLabel />
        </div>
      </SheetContent>
    </Sheet>
  );
}
