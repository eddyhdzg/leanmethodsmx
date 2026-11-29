import { describe, expect, it } from "vitest";
import { greenBelt, greenBeltNov2024, homePage } from "./fixtures";
import { CohortSchema, PageSchema, ProgramSchema } from "./schema";

describe("content schemas", () => {
  it("accept the seeded fixtures", () => {
    expect(PageSchema.parse(homePage)).toEqual(homePage);
    expect(ProgramSchema.parse(greenBelt)).toEqual(greenBelt);
    expect(CohortSchema.parse(greenBeltNov2024)).toEqual(greenBeltNov2024);
  });

  it("name the field a program is missing", () => {
    const { hours: _hours, ...withoutHours } = greenBelt;
    const result = ProgramSchema.safeParse(withoutHours);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["hours"]);
  });

  it("reject a cohort that ends before it starts", () => {
    const result = CohortSchema.safeParse({
      ...greenBeltNov2024,
      end: "2024-11-02",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["end"]);
  });

  it("reject impossible calendar dates", () => {
    const result = CohortSchema.safeParse({
      ...greenBeltNov2024,
      start: "2025-02-30",
    });
    expect(result.success).toBe(false);
  });

  it("reject a path with a locale prefix or a trailing slash", () => {
    for (const path of [
      "/entrenamiento/",
      "entrenamiento",
      "/Entrenamiento",
      "/en/entrenamiento",
      "/es",
    ]) {
      expect(PageSchema.safeParse({ ...homePage, path }).success).toBe(false);
    }
  });

  it("keep meta descriptions within 160 characters", () => {
    const description = "a".repeat(161);
    expect(PageSchema.safeParse({ ...homePage, description }).success).toBe(
      false
    );
  });
});
