import { Link } from "@tanstack/react-router";
import { MailIcon, MessageCircleIcon, PhoneIcon } from "lucide-react";
import { calendarDate } from "@/content/cohort";
import type { PublicContact } from "@/lib/contact";
import { telHref, whatsappHref } from "@/lib/contact";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { Container } from "./container";
import { LanguageSwitch } from "./language-switch";
import { LogoCopy } from "./logo";
import { NAV_LINKS } from "./nav-links";

const LINK =
  "focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm focus-visible:outline-hidden focus-visible:ring-3 [&_svg]:size-4 [&_svg]:shrink-0";
const GRAY_LINK = cn(LINK, "text-muted-foreground hover:text-foreground");
const BLUE_LINK = cn(
  LINK,
  "font-ui text-ink hover:text-ink-strong font-medium"
);

/**
 * The US footer, white on light: the logo and the site map on the left, the
 * contact block in brand blue on the right, then the privacy notice, the
 * same page in the other language (the header's switch, labeled) and the
 * copyright. `null` contact (no PUBLIC_CONTACT): no block.
 */
export function Footer({
  contact,
}: Readonly<{ contact: PublicContact | null }>) {
  // Monterrey's year, at render: a module-scope value would freeze with a
  // long-lived Worker isolate. A page prerendered in December keeps its year
  // until the next build, hence suppressHydrationWarning.
  const year = calendarDate(new Date()).slice(0, 4);
  return (
    <footer className="bg-background border-t">
      <Container className="flex flex-col gap-8 pt-14 pb-8 md:flex-row md:justify-between">
        <div className="flex flex-col gap-6">
          <Link
            className="focus-visible:ring-ring flex min-h-11 self-start rounded-md focus-visible:ring-3 focus-visible:outline-hidden"
            to="/"
          >
            <LogoCopy className="h-auto w-40" />
          </Link>
          <nav aria-label={m.footer_nav_label()}>
            <ul className="-mx-3 flex flex-wrap">
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <Link className={GRAY_LINK} to={link.to}>
                    {link.label()}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {contact ? <ContactBlock contact={contact} /> : null}
      </Container>
      <div className="border-t">
        <Container className="flex flex-col gap-2 py-4 text-sm md:flex-row md:items-center md:justify-between">
          <div className="-mx-3 flex flex-wrap items-center gap-x-2">
            <Link className={BLUE_LINK} to="/aviso-de-privacidad">
              {m.footer_privacy()}
            </Link>
            <LanguageSwitch className={BLUE_LINK} withLabel />
          </div>
          <p className="text-muted-foreground">
            <span suppressHydrationWarning>© {year}</span> {m.home_title()}.{" "}
            {m.footer_rights()}
          </p>
        </Container>
      </div>
    </footer>
  );
}

function ContactBlock({ contact }: Readonly<{ contact: PublicContact }>) {
  const { address, email, phone } = contact;
  return (
    <address className="-mx-3 flex flex-col not-italic">
      <p className="font-ui text-statement px-3 pb-1 text-2xl font-medium">
        {m.nav_contact()}
      </p>
      {email ? (
        <a className={BLUE_LINK} href={`mailto:${email}`}>
          <MailIcon aria-hidden />
          <span className="sr-only">{m.footer_email()}: </span>
          {email}
        </a>
      ) : null}
      {phone ? (
        <a className={BLUE_LINK} href={telHref(phone)}>
          <PhoneIcon aria-hidden />
          <span className="sr-only">{m.footer_phone()}: </span>
          {phone}
        </a>
      ) : null}
      {phone ? (
        <a className={BLUE_LINK} href={whatsappHref(phone)}>
          <MessageCircleIcon aria-hidden />
          WhatsApp
        </a>
      ) : null}
      {address ? (
        <p className="text-ink px-3 py-2 text-sm">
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
