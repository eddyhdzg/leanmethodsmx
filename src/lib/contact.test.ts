import { describe, expect, it } from "vitest";
import { telHref, whatsappHref } from "./contact";

// A made-up Mexico City number, printed the usual way.
const PHONE = "+52 55 1234 5678";

describe("contact links", () => {
  it("dials the number in international form", () => {
    expect(telHref(PHONE)).toBe("tel:+525512345678");
  });

  it("opens WhatsApp with digits only", () => {
    expect(whatsappHref(PHONE)).toBe("https://wa.me/525512345678");
  });
});
