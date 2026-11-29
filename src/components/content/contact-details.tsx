import {
  addressLines,
  phoneText,
  telHref,
  whatsappHref,
} from "@/content/contact";
import type { Contact } from "@/content/schema";
import { HTML_LANG } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

const LINK =
  "text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-4";

/** Email, phone, WhatsApp and address (PUBLIC_CONTACT). */
export function ContactDetails({ contact }: Readonly<{ contact: Contact }>) {
  return (
    <address className="mt-10 grid gap-6 not-italic sm:grid-cols-2">
      <div>
        <p className="font-ui text-muted-foreground text-sm">
          {m.contact_email()}
        </p>
        <a className={LINK} href={`mailto:${contact.email}`}>
          {contact.email}
        </a>
      </div>
      <div>
        <p className="font-ui text-muted-foreground text-sm">
          {m.contact_phone()}
        </p>
        <a className={LINK} href={telHref(contact.telephone)}>
          {phoneText(contact.telephone)}
        </a>
      </div>
      <div>
        <p className="font-ui text-muted-foreground text-sm">
          {m.contact_whatsapp()}
        </p>
        <a className={LINK} href={whatsappHref(contact.telephone)}>
          {m.contact_whatsapp_link()}
        </a>
      </div>
      <div>
        <p className="font-ui text-muted-foreground text-sm">
          {m.contact_address()}
        </p>
        <p className="py-2">
          {addressLines(contact.address, HTML_LANG[getLocale()]).map((line) => (
            <span className="block" key={line}>
              {line}
            </span>
          ))}
        </p>
      </div>
    </address>
  );
}
