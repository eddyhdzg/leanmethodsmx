import type { PublicContact } from "@/lib/contact";
import { telHref, whatsappHref } from "@/lib/contact";
import { m } from "@/paraglide/messages.js";

// The US contact column: each label in the mid blue at 24 px (AA only from
// that size), its value in navy below it.
const LABEL = "font-ui text-statement text-2xl font-medium";
const LINK =
  "font-ui text-primary focus-visible:ring-ring inline-flex min-h-11 items-center rounded-md font-semibold wrap-anywhere focus-visible:outline-hidden hover:underline hover:underline-offset-4 focus-visible:ring-3";

/** Address, email, phone and WhatsApp, from PUBLIC_CONTACT. */
export function ContactDetails({
  contact,
}: Readonly<{ contact: PublicContact }>) {
  const { address, email, phone } = contact;
  return (
    <address className="grid content-start gap-8 not-italic">
      {address ? (
        <div>
          <p className={LABEL}>{m.contact_address()}</p>
          <p className="py-2">
            {address.map((line) => (
              <span className="block" key={line}>
                {line}
              </span>
            ))}
          </p>
        </div>
      ) : null}
      {email ? (
        <div>
          <p className={LABEL}>{m.contact_email()}</p>
          <a className={LINK} href={`mailto:${email}`}>
            {email}
          </a>
        </div>
      ) : null}
      {phone ? (
        <div>
          <p className={LABEL}>{m.contact_phone()}</p>
          <a className={LINK} href={telHref(phone)}>
            {phone}
          </a>
        </div>
      ) : null}
      {phone ? (
        <div>
          <p className={LABEL}>{m.contact_whatsapp()}</p>
          <a className={LINK} href={whatsappHref(phone)}>
            {m.contact_whatsapp_link()}
          </a>
        </div>
      ) : null}
    </address>
  );
}
