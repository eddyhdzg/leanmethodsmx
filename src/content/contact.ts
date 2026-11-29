import type { PublicContact } from "@/lib/contact";
import type { Contact } from "./schema";

/**
 * Public contact details for the footer, /contacto and JSON-LD (brief 06).
 * The repo is public, so they are never committed: the PUBLIC_CONTACT build
 * variable carries them (validated by src/lib/build-env.ts and inlined by
 * vite.config.ts). `null` until it is set, and pages then leave the contact
 * block out.
 */
export const contact: Contact | null = __CONTACT__;

const DASH = /-/gu;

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

/** The block the footer and /contacto print, in `lang`; `null` when unset. */
export function publicContact(
  lang: string,
  source: Contact | null = contact
): PublicContact | null {
  if (!source) {
    return null;
  }
  return {
    email: source.email,
    phone: phoneText(source.telephone),
    address: addressLines(source.address, lang),
  };
}
