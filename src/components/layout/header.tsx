import { Link, useRouterState } from "@tanstack/react-router";
import { MenuIcon } from "lucide-react";
import type { ComponentProps, ComponentType } from "react";
import {
  lazy,
  Suspense,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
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

/**
 * From 1024 px, the US header: the logo centered at 180 px, search and the
 * theme at the right of its row, the nav spread evenly on a row beneath.
 * Below, the logo on the left (144 px) and the hamburger. No bottom border:
 * a page's hero starts right under it.
 */
export function Header() {
  return (
    <header className="bg-background">
      <Container className="flex h-18 items-center gap-1 lg:grid lg:h-auto lg:grid-cols-[1fr_auto_1fr] lg:pt-5">
        <Link
          className="focus-visible:ring-ring mr-auto flex min-h-11 shrink-0 items-center rounded-md outline-none focus-visible:ring-3 lg:col-start-2 lg:mr-0"
          to="/"
        >
          <Logo className="h-auto w-36 lg:w-45" />
        </Link>
        <div className="flex items-center gap-1 lg:col-start-3 lg:justify-self-end">
          <SearchButton />
          {/* Copiar correo only once PUBLIC_CONTACT gives the site an email
              (src/content/contact.ts), as the footer prints it. */}
          <SearchLauncher email={contact?.email ?? null} />
          {__FEATURE_EN__ ? (
            <LanguageSwitch className="hidden lg:inline-flex" />
          ) : null}
          <ThemeToggle className="hidden lg:inline-flex" />
          <MobileMenu />
        </div>
      </Container>
      <nav aria-label={m.nav_label()} className="hidden lg:block">
        <Container>
          <ul className="flex justify-evenly">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  className="font-ui text-ink hover:text-ink-strong focus-visible:ring-ring aria-[current=page]:text-ink-strong inline-flex h-12 items-center rounded-md px-3 text-base font-medium whitespace-nowrap outline-none focus-visible:ring-3 aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8"
                  to={link.to}
                >
                  {link.label()}
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </nav>
    </header>
  );
}

// Whether React runs the page yet: false in the prerendered HTML and while
// hydrating it, true from the render after. It never changes back, so there
// is nothing to subscribe to.
function subscribeNothing(): () => void {
  return () => undefined;
}
function hydratedOnClient() {
  return true;
}
function notOnServer() {
  return false;
}

/** The hamburger, below 1024 px, and the lazily loaded menu it opens. */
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

  // Off, and dimmed by `disabled:opacity-50`, until React hydrates: a tap on
  // the prerendered button would reach no handler and vanish, on a slow
  // phone for seconds. On from the first render after hydration.
  const hydrated = useSyncExternalStore(
    subscribeNothing,
    hydratedOnClient,
    notOnServer
  );

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        className={buttonVariants({
          variant: "ghost",
          size: "icon",
          className: "lg:hidden",
        })}
        disabled={!hydrated}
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
