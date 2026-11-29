import { describe, expect, it } from "vitest";
import { addressLines, phoneText, telHref, whatsappHref } from "./contact";

const address = {
  streetAddress: "Calle Ejemplo 100",
  addressLocality: "Monterrey",
  addressRegion: "Nuevo León",
  postalCode: "64000",
  addressCountry: "MX",
};

describe("contact links and text", () => {
  it("dials, chats and prints the number", () => {
    expect(telHref("+52-81-0000-0000")).toBe("tel:+528100000000");
    expect(whatsappHref("+52-81-0000-0000")).toBe("https://wa.me/528100000000");
    expect(phoneText("+52-81-0000-0000")).toBe("+52 81 0000 0000");
  });

  it("prints the address with the country named in the page language", () => {
    expect(addressLines(address, "es-MX")).toEqual([
      "Calle Ejemplo 100",
      "Monterrey, Nuevo León 64000",
      "México",
    ]);
    expect(addressLines({ ...address, addressCountry: "US" }, "en")[2]).toBe(
      "United States"
    );
  });
});
