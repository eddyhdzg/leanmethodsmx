/**
 * The public contact block, shown by the footer and /contacto. Brief 02
 * supplies it from `content/contact.json`; the values come from configuration,
 * never from this public repository.
 */
export interface PublicContact {
  /** The postal address, one entry per printed line. */
  address: readonly string[] | null;
  email: string | null;
  /** As printed, with the country code: "+52 55 1234 5678". */
  phone: string | null;
}

const NOT_A_DIGIT = /\D/gu;

/** `tel:` takes the number in international form, digits only. */
export function telHref(phone: string): string {
  return `tel:+${phone.replace(NOT_A_DIGIT, "")}`;
}

/** wa.me takes the country code and number, digits only, no "+". */
export function whatsappHref(phone: string): string {
  return `https://wa.me/${phone.replace(NOT_A_DIGIT, "")}`;
}
