import { describe, expect, it } from "vitest";
import type { Locale } from "@/paraglide/runtime.js";
import { locales } from "@/paraglide/runtime.js";
import { draw } from "../../../test/stub-page";
import { ClientLogoBand } from "./client-logos";

const TITLE = {
  es: "Algunos de nuestros clientes",
  en: "Some of our clients",
} satisfies Record<Locale, string>;

const CLIENTS = [
  "ArcelorMittal",
  "CFE",
  "Continental",
  "Emerson",
  "Fresnillo",
  "Grupo GONHER",
  "Kyocera AVX",
  "LEGO",
  "Lenovo",
  "LG",
  "Linde",
  "Siemens",
  "Tyson",
];

describe("ClientLogoBand", () => {
  it.each(locales)(
    "titles the band and its logo strip in %s",
    async (locale) => {
      const page = await draw(<ClientLogoBand />, locale);
      expect(page.querySelector("h2")?.textContent).toBe(TITLE[locale]);
      expect(page.querySelector("ul")?.getAttribute("aria-label")).toBe(
        TITLE[locale]
      );
    }
  );

  it("shows the 13 clients' logos, each named after its company", async () => {
    const page = await draw(<ClientLogoBand />);
    const logos = [...page.querySelectorAll("li")].map((item) =>
      [...item.querySelectorAll("img")].map((logo) => logo.getAttribute("alt"))
    );
    expect(logos).toHaveLength(13);
    expect(logos).toEqual(CLIENTS.map((name) => [name]));
  });
});
