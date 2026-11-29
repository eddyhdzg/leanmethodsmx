import { describe, expect, it } from "vitest";
import { z } from "zod/mini";
import {
  LeadFormSchema,
  LeadProgramSchema,
  LeadRequestSchema,
  programLabel,
} from "./lead-schema";

const FORM = {
  name: "  Ana   López ",
  email: " ana@example.com ",
  phone: "",
  company: "",
  role: "",
  city: "",
  program: "green-belt",
  message: "",
  consent: true,
};

function errorsOf(input: unknown) {
  const result = LeadFormSchema.safeParse(input);
  return result.success ? {} : z.flattenError(result.error).fieldErrors;
}

describe("LeadFormSchema", () => {
  it("tidies the text and turns empty optional fields into null", () => {
    expect(LeadFormSchema.parse(FORM)).toEqual({
      name: "Ana López",
      email: "ana@example.com",
      phone: null,
      company: null,
      role: null,
      city: null,
      program: "green-belt",
      message: null,
      consent: true,
    });
  });

  it("explains a bad email and a missing consent in Spanish", () => {
    const errors = errorsOf({ ...FORM, email: "ana@", consent: false });
    expect(errors.email).toEqual([
      "Escribe un correo válido, por ejemplo nombre@empresa.com.",
    ]);
    expect(errors.consent).toEqual([
      "Para contactarte necesitamos que aceptes el aviso de privacidad.",
    ]);
  });

  it("asks for a name and a program", () => {
    const errors = errorsOf({ ...FORM, name: "   ", program: "" });
    expect(errors.name).toEqual(["Escribe tu nombre."]);
    expect(errors.program).toEqual(["Selecciona un programa."]);
  });

  it("takes a phone with separators and refuses one that is not", () => {
    expect(
      LeadFormSchema.parse({ ...FORM, phone: "+52 (81) 5555-0100" }).phone
    ).toBe("+52 (81) 5555-0100");
    expect(errorsOf({ ...FORM, phone: "llámame" }).phone).toEqual([
      "Escribe un teléfono válido, con lada.",
    ]);
    expect(errorsOf({ ...FORM, phone: "12345" }).phone).toHaveLength(1);
  });

  it("keeps one line per single-line field, so no header can be injected", () => {
    const parsed = LeadFormSchema.parse({
      ...FORM,
      name: "Ana\r\nBcc: someone@example.com",
    });
    expect(parsed.name).toBe("Ana Bcc: someone@example.com");
  });

  it("keeps the message's line breaks and caps its length", () => {
    expect(
      LeadFormSchema.parse({ ...FORM, message: "Hola\r\n\r\nGracias" }).message
    ).toBe("Hola\n\nGracias");
    expect(
      errorsOf({ ...FORM, message: "x".repeat(2001) }).message
    ).toHaveLength(1);
  });
});

describe("LeadRequestSchema", () => {
  const REQUEST = { ...FORM, page: "/contacto", locale: "es" };

  it("takes the page as a path on this site", () => {
    expect(LeadRequestSchema.safeParse(REQUEST).success).toBe(true);
    for (const page of [
      "https://elsewhere.example/",
      "//elsewhere.example",
      "/\\elsewhere.example",
      "/contacto\\..\\x",
      "/contacto?x=1",
      "contacto",
    ]) {
      expect(LeadRequestSchema.safeParse({ ...REQUEST, page }).success).toBe(
        false
      );
    }
  });

  it("takes only the site's locales", () => {
    expect(
      LeadRequestSchema.safeParse({ ...REQUEST, locale: "fr" }).success
    ).toBe(false);
  });
});

describe("programLabel", () => {
  it("names every program the form offers", () => {
    for (const program of LeadProgramSchema.options) {
      expect(programLabel(program, "es").length).toBeGreaterThan(0);
    }
    expect(programLabel("consultoria", "es")).toBe("Consultoría");
    expect(programLabel("consultoria", "en")).toBe("Consulting");
  });
});
