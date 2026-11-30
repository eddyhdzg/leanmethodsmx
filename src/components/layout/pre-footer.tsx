import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { Band } from "@/components/sections/band";
import { buttonVariants } from "@/components/ui/button-variants";
import { m } from "@/paraglide/messages.js";

/**
 * The navy call to action closing every page, in place of the US site's
 * newsletter band (MX has none). Not on /contacto, the page it links to.
 * Its button is the brand pill inverted: white on navy, light on dark.
 */
export function PreFooter() {
  const contactPage = useRouterState({
    select: (state) =>
      state.matches.some((match) => match.routeId === "/contacto"),
  });
  if (contactPage) {
    return null;
  }
  return (
    <Band
      className="mt-auto py-16 md:py-24"
      title={m.cta_title()}
      variant="navy"
    >
      <p className="max-w-2xl text-lg text-balance">{m.contact_intro()}</p>
      <Link
        className={buttonVariants({
          variant: "brand",
          className:
            "bg-band-foreground text-band hover:bg-band-foreground/90 focus-visible:ring-band-foreground/60",
        })}
        to="/contacto"
      >
        {m.cta_button()}
        <ChevronRightIcon aria-hidden />
      </Link>
    </Band>
  );
}
