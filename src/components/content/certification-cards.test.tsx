import { describe, expect, it, it as test } from "vitest";
import type { Program } from "@/content/schema";
import type { Locale } from "@/paraglide/runtime.js";
import { locales } from "@/paraglide/runtime.js";
import { draw } from "../../../test/stub-page";
import { CertificationCards } from "./certification-cards";

const program = (
  slug: string,
  name: string,
  modalities: Program["modalities"] = ["in-person", "online"]
): Program => ({
  slug,
  name,
  hours: 54,
  modalities,
  modules: 4,
  summary: `${name}: proyectos de mejora.`,
});

const GREEN_BELT = program("green-belt", "Green Belt", ["online"]);
/** The site's six programs, each with a belt photo. */
const PROGRAMS = [
  program("champion", "Champion"),
  program("yellow-belt", "Yellow Belt"),
  GREEN_BELT,
  program("black-belt", "Black Belt"),
  program("upgrade-black-belt", "Upgrade a Black Belt"),
  program("master-black-belt", "Master Black Belt"),
];

/** What the Green Belt's card says in each language. */
const WORDS = {
  es: {
    heading: "Explora las certificaciones disponibles",
    href: "/entrenamiento/green-belt",
    label: "Entrenamiento: Certificación Green Belt",
    lang: "es-MX",
    link: "Entrenamiento",
    modality: "En línea",
    photo:
      "Participantes en un salón de entrenamiento, bajo el letrero Green Belt",
    title: "Certificación Green Belt",
  },
  en: {
    heading: "Explore the available certifications",
    href: "/en/training/green-belt",
    label: "Training: Green Belt certification",
    lang: "en",
    link: "Training",
    modality: "Online",
    photo: "Participants in a training room, under a Green Belt banner",
    title: "Green Belt certification",
  },
} satisfies Record<Locale, Record<string, string>>;

const drawCards = (programs: Program[], locale: Locale = "es") =>
  draw(<CertificationCards locale={locale} programs={programs} />, locale);

describe.each(locales)("a certification card in %s", (locale) => {
  const words = WORDS[locale];

  test("sits in a section named by its heading", async () => {
    const page = await drawCards([GREEN_BELT], locale);
    const heading = page.querySelector("h2");
    expect(heading?.textContent).toBe(words.heading);
    expect(heading?.getAttribute("id")).toBe("certificaciones");
    expect(page.querySelector("section")?.getAttribute("aria-labelledby")).toBe(
      "certificaciones"
    );
  });

  test("says the certification, its modality and its summary", async () => {
    const page = await drawCards([GREEN_BELT], locale);
    const [modality, summary] = page.querySelectorAll("p");
    expect(page.querySelector("h3")?.textContent).toBe(words.title);
    expect(modality?.textContent).toBe(words.modality);
    expect(summary?.textContent).toBe(GREEN_BELT.summary);
    expect(summary?.getAttribute("lang")).toBe(words.lang);
  });

  test("links to the program's page, under a name that says which", async () => {
    const page = await drawCards([GREEN_BELT], locale);
    const pill = page.querySelector("a");
    expect(pill?.getAttribute("href")).toBe(words.href);
    expect(pill?.getAttribute("aria-label")).toBe(words.label);
    expect(pill?.textContent).toBe(words.link);
    const chevron = pill?.querySelector("svg");
    expect(chevron?.getAttribute("aria-hidden")).toBe("true");
  });

  test("names the belt on its photo", async () => {
    const page = await drawCards([GREEN_BELT], locale);
    expect(page.querySelector("img")?.getAttribute("alt")).toBe(words.photo);
  });
});

describe("CertificationCards", () => {
  it("lists one card per program, in the order given", async () => {
    const programs = [...PROGRAMS].reverse();
    const page = await drawCards(programs);
    const titles = [...page.querySelectorAll("li")].map((item) =>
      [...item.querySelectorAll("article")].map(
        (card) => card.querySelector("h3")?.textContent
      )
    );
    expect(titles).toEqual(
      programs.map(({ name }) => [`Certificación ${name}`])
    );
  });

  it("shows every program's belt, the upgrade's being the Black Belt", async () => {
    const page = await drawCards(PROGRAMS);
    const photos = [...page.querySelectorAll("article")].map((card) =>
      card.querySelector("img")?.getAttribute("alt")
    );
    expect(photos).toEqual(
      [
        "Champion",
        "Yellow Belt",
        "Green Belt",
        "Black Belt",
        "Black Belt",
        "Master Black Belt",
      ].map(
        (belt) =>
          `Participantes en un salón de entrenamiento, bajo el letrero ${belt}`
      )
    );
  });

  it("draws no image for a program without a belt photo", async () => {
    const page = await drawCards([program("lean-office", "Lean Office")]);
    expect(page.querySelectorAll("article")).toHaveLength(1);
    expect(page.querySelector("picture")).toBeNull();
    expect(page.querySelector("img")).toBeNull();
  });
});
