import { describe, expect, it } from "vitest";
import { pageData, pickLists } from "./bundled";
import { greenBeltNov2024 } from "./fixtures";
import { localized } from "./load";
import { readContent } from "./read-content";
import type { Testimonial } from "./schema";

const content = readContent();
const NOW = new Date("2026-11-30T12:00:00-06:00");

const testimonial: Testimonial = {
  name: "Ana María López",
  role: "Gerente de calidad",
  company: "Empresa Ejemplo",
  text: "El proyecto nos ahorró meses.",
  photo: null,
};

/** Every list with a row, so a list left out cannot pass for an asked one. */
const ALL = {
  cohorts: [greenBeltNov2024],
  matrix: content.matrix,
  programs: content.programs,
  testimonials: [testimonial],
};

describe("pickLists", () => {
  it("keeps the lists a route asks for and empties the rest", () => {
    expect(pickLists(ALL, ["testimonials"])).toEqual({
      cohorts: [],
      matrix: null,
      programs: [],
      testimonials: ALL.testimonials,
    });
    expect(pickLists(ALL, ["cohorts", "matrix"])).toEqual({
      cohorts: ALL.cohorts,
      matrix: ALL.matrix,
      programs: [],
      testimonials: [],
    });
    expect(pickLists(ALL, [])).toEqual({
      cohorts: [],
      matrix: null,
      programs: [],
      testimonials: [],
    });
  });

  it("gives every list to a caller that names none (a tab from before)", () => {
    expect(pickLists(ALL)).toEqual(ALL);
  });
});

describe("pageData", () => {
  it("gives a page its blocks, never the Markdown they came from", () => {
    const { page } = pageData("que-programa-elegir", "es", NOW, []);
    expect(page.blocks.length).toBeGreaterThan(0);
    expect("body" in page).toBe(false);
  });

  it("leaves the program list and table off a page that asks for neither", () => {
    const about = pageData("quienes-somos", "es", NOW, ["testimonials"]);
    expect(about.programs).toEqual([]);
    expect(about.matrix).toBeNull();
    const choose = pageData("que-programa-elegir", "es", NOW, [
      "matrix",
      "programs",
    ]);
    expect(choose.matrix).toEqual(content.matrix);
    expect(choose.programs).toEqual(content.programs);
  });

  it("gives an English page its English text, figures, programs and table", () => {
    const english = localized(content, "en");
    const training = pageData("entrenamiento", "en", NOW, [
      "matrix",
      "programs",
    ]);
    expect(training.page.locale).toBe("en");
    expect(training.page.title).toBe(
      content.pages.find((p) => p.id === "entrenamiento" && p.locale === "en")
        ?.title
    );
    expect(training.stats).toEqual(english.stats.entrenamiento);
    expect(training.matrix).toEqual(english.matrix);
    expect(training.programs).toEqual(english.programs);
    // Its breadcrumbs name the English parent page.
    const program = pageData("green-belt", "en", NOW, []);
    expect(program.trail).toEqual([
      { name: training.page.title, path: "/entrenamiento" },
    ]);
  });
});
