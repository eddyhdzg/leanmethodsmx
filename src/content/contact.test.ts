import { describe, expect, it } from "vitest";
import { addressLines, phoneText, publicContact } from "./contact";

const contact = {
  email: "contacto@example.com",
  telephone: "+52-81-0000-0000",
  address: {
    streetAddress: "Calle Ejemplo 100",
    addressLocality: "Monterrey",
    addressRegion: "Nuevo León",
    postalCode: "64000",
    addressCountry: "MX",
  },
};

describe("contact text", () => {
  it("prints the number as people read it", () => {
    expect(phoneText("+52-81-0000-0000")).toBe("+52 81 0000 0000");
  });

  it("prints the address with the country named in the page language", () => {
    expect(addressLines(contact.address, "es-MX")).toEqual([
      "Calle Ejemplo 100",
      "Monterrey, Nuevo León 64000",
      "México",
    ]);
    expect(
      addressLines({ ...contact.address, addressCountry: "US" }, "en")[2]
    ).toBe("United States");
  });

  it("gives the footer its block, or nothing without PUBLIC_CONTACT", () => {
    expect(publicContact("es-MX", contact)).toEqual({
      email: "contacto@example.com",
      phone: "+52 81 0000 0000",
      address: ["Calle Ejemplo 100", "Monterrey, Nuevo León 64000", "México"],
    });
    // vitest.config.ts builds with no PUBLIC_CONTACT.
    expect(publicContact("es-MX")).toBeNull();
  });
});
