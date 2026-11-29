import type { Contact } from "./schema";

/**
 * Public contact details for the footer, /contacto and JSON-LD (brief 06).
 * The repo is public, so they are never committed: the PUBLIC_CONTACT build
 * variable carries them (validated by src/lib/build-env.ts and inlined by
 * vite.config.ts). `null` until it is set, and pages then leave the contact
 * block out.
 */
export const contact: Contact | null = __CONTACT__;

const NOT_A_DIGIT = /\D/gu;
const DASH = /-/gu;

/** `tel:` takes the number in international form, digits only. */
export function telHref(telephone: string): string {
  return `tel:+${telephone.replace(NOT_A_DIGIT, "")}`;
}

/** wa.me takes the country code and number, digits only, no "+". */
export function whatsappHref(telephone: string): string {
  return `https://wa.me/${telephone.replace(NOT_A_DIGIT, "")}`;
}

/** As people read it: `+52-81-1234-5678` → `+52 81 1234 5678`. */
export function phoneText(telephone: string): string {
  return telephone.replace(DASH, " ");
}

/** The postal address in printed lines, the country named in `lang`. */
export function addressLines(
  address: Contact["address"],
  lang: string
): string[] {
  const country =
    new Intl.DisplayNames([lang], { type: "region" }).of(
      address.addressCountry
    ) ?? address.addressCountry;
  return [
    address.streetAddress,
    `${address.addressLocality}, ${address.addressRegion} ${address.postalCode}`,
    country,
  ];
}
