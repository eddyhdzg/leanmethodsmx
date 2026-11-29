import { Link } from "@tanstack/react-router";
import { MailIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import { calendarDate } from "@/content/cohort";
import type { PublicContact } from "@/lib/contact";
import { telHref, whatsappHref } from "@/lib/contact";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { Container } from "./container";
import { NAV_LINKS } from "./nav-links";

const LINK =
  "text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm outline-none focus-visible:ring-3 [&_svg]:size-4 [&_svg]:shrink-0";

/** `null` contact: no block, until brief 02 provides it. */
export function Footer({
  contact,
}: Readonly<{ contact: PublicContact | null }>) {
  // Monterrey's year, at render: a module-scope value would freeze with a
  // long-lived Worker isolate. A page prerendered in December keeps its year
  // until the next build, hence suppressHydrationWarning.
  const year = calendarDate(new Date()).slice(0, 4);
  return (
    <footer className="bg-muted border-t">
      <Container className="grid gap-8 py-10 md:grid-cols-2">
        <nav aria-label={m.footer_nav_label()}>
          <ul className="-mx-3 grid sm:grid-cols-2">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link className={LINK} to={link.to}>
                  {link.label()}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {contact ? <ContactBlock contact={contact} /> : null}
      </Container>
      <div className="border-t">
        <Container className="text-muted-foreground flex flex-col gap-2 py-4 text-sm md:flex-row md:items-center md:justify-between">
          <p>
            <span suppressHydrationWarning>© {year}</span> {m.home_title()}.{" "}
            {m.footer_rights()}
          </p>
          <Link className={cn(LINK, "-mx-3")} to="/aviso-de-privacidad">
            {m.footer_privacy()}
          </Link>
        </Container>
      </div>
    </footer>
  );
}

function ContactBlock({ contact }: Readonly<{ contact: PublicContact }>) {
  const { address, email, phone } = contact;
  return (
    <address className="-mx-3 flex flex-col not-italic">
      <p className="font-ui text-foreground px-3 pb-1 text-sm font-semibold">
        {m.nav_contact()}
      </p>
      {email ? (
        <a className={LINK} href={`mailto:${email}`}>
          <MailIcon aria-hidden />
          <span className="sr-only">{m.footer_email()}: </span>
          {email}
        </a>
      ) : null}
      {phone ? (
        <a className={LINK} href={telHref(phone)}>
          <PhoneIcon aria-hidden />
          <span className="sr-only">{m.footer_phone()}: </span>
          {phone}
        </a>
      ) : null}
      {phone ? (
        <a className={LINK} href={whatsappHref(phone)}>
          <MessageCircleIcon aria-hidden />
          WhatsApp
        </a>
      ) : null}
      {address ? (
        <p className="text-muted-foreground px-3 py-2 text-sm">
          {address.map((line) => (
            <span className="block" key={line}>
              {line}
            </span>
          ))}
        </p>
      ) : null}
    </address>
  );
}
