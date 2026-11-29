import type { PublicContact } from "@/lib/contact";
import { telHref, whatsappHref } from "@/lib/contact";
import { m } from "@/paraglide/messages.js";

const LINK =
  "text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-4";
const LABEL = "font-ui text-muted-foreground text-sm";

/** Email, phone, WhatsApp and address, from PUBLIC_CONTACT. */
export function ContactDetails({
  contact,
}: Readonly<{ contact: PublicContact }>) {
  const { address, email, phone } = contact;
  return (
    <address className="grid content-start gap-6 not-italic">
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
    </address>
  );
}
