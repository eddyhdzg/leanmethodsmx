import { Link, useRouterState } from "@tanstack/react-router";
import { MenuIcon } from "lucide-react";
import type { ComponentProps, ComponentType } from "react";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { SearchLauncher } from "@/components/search/search-launcher";
import { buttonVariants } from "@/components/ui/button-variants";
import { contact } from "@/content/contact";
import { chunkFallback } from "@/lib/chunk-reload";
import { m } from "@/paraglide/messages.js";
import { Container } from "./container";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";
import type { MobileNav as MobileNavPanel } from "./mobile-nav";
import { NAV_LINKS } from "./nav-links";
import { SearchButton } from "./search-button";
import { ThemeToggle } from "./theme-toggle";

// Its own chunk: the Sheet (Base UI Dialog) is fetched on the first tap of
// the hamburger, never on page load (chunk-reload.ts if it fails).
const MobileNav = lazy(
  async (): Promise<{
    default: ComponentType<ComponentProps<typeof MobileNavPanel>>;
  }> => {
    try {
      const module = await import("./mobile-nav");
      return { default: module.MobileNav };
    } catch (error) {
      return await chunkFallback(error);
    }
  }
);

export function Header() {
  return (
    <header className="border-b">
      <Container className="flex h-16 items-center gap-1">
        <Link
          className="focus-visible:ring-ring mr-auto flex min-h-11 shrink-0 items-center rounded-md outline-none focus-visible:ring-3"
          to="/"
        >
          <Logo className="h-9 w-auto" />
        </Link>
        <nav aria-label={m.nav_label()} className="hidden md:block">
          <ul className="flex items-center">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  className="font-ui text-foreground hover:bg-muted focus-visible:ring-ring aria-[current=page]:text-primary inline-flex h-11 items-center rounded-md px-2 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-3 aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8 lg:px-3"
                  to={link.to}
                >
                  {link.label()}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <SearchButton />
        {/* Copiar correo only once PUBLIC_CONTACT gives the site an email
            (src/content/contact.ts), as the footer prints it. */}
        <SearchLauncher email={contact?.email ?? null} />
        {__FEATURE_EN__ ? (
          <LanguageSwitch className="hidden md:inline-flex" />
        ) : null}
        <ThemeToggle className="hidden md:inline-flex" />
        <MobileMenu />
      </Container>
    </header>
  );
}

/** The hamburger, below 768 px, and the lazily loaded menu it opens. */
function MobileMenu() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Mount the menu (and fetch its chunk) only once it has been asked for.
  const [wanted, setWanted] = useState(false);
  const show = useCallback(() => {
    setWanted(true);
    setOpen(true);
  }, []);

  // Any navigation closes it: a link inside it, or the browser's back button.
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const [shownPathname, setShownPathname] = useState(pathname);
  if (pathname !== shownPathname) {
    setShownPathname(pathname);
    setOpen(false);
  }

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        className={buttonVariants({
          variant: "ghost",
          size: "icon",
          className: "md:hidden",
        })}
        onClick={show}
        ref={trigger}
        type="button"
      >
        <MenuIcon aria-hidden />
        <span className="sr-only">{m.nav_menu_open()}</span>
      </button>
      {wanted ? (
        <Suspense fallback={null}>
          <MobileNav finalFocus={trigger} onOpenChange={setOpen} open={open} />
        </Suspense>
      ) : null}
    </>
  );
}
