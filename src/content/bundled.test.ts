import { describe, expect, it } from "vitest";
import { pageData } from "./bundled";
import { readContent } from "./read-content";

const content = readContent();
const NOW = new Date("2026-11-30T12:00:00-06:00");

describe("pageData", () => {
  it("gives a page its blocks, never the Markdown they came from", () => {
    const { page } = pageData("que-programa-elegir", "es", NOW, []);
    expect(page.blocks.length).toBeGreaterThan(0);
    expect("body" in page).toBe(false);
  });

  it("carries only the lists the route asks for", () => {
    const about = pageData("quienes-somos", "es", NOW, ["testimonials"]);
    expect(about.programs).toEqual([]);
    expect(about.cohorts).toEqual([]);
    expect(about.matrix).toBeNull();
    expect(about.testimonials).toEqual(content.testimonials);
    const choose = pageData("que-programa-elegir", "es", NOW, [
      "matrix",
      "programs",
    ]);
    expect(choose.matrix).toEqual(content.matrix);
    expect(choose.programs).toEqual(content.programs);
    expect(choose.testimonials).toEqual([]);
  });

  it("gives every list to a caller that names none (a tab from before)", () => {
    const data = pageData("entrenamiento", "es", NOW);
    expect(data.matrix).toEqual(content.matrix);
    expect(data.programs).toEqual(content.programs);
    expect(data.testimonials).toEqual(content.testimonials);
  });
});
