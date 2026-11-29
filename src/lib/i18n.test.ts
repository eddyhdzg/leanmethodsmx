import { describe, expect, it } from "vitest";
import { englishOffPath, isLocaleEnabled } from "./i18n";

// vitest.config.ts defines __FEATURE_EN__ as false, as in every build today.
describe("English while FEATURE_EN is off", () => {
  it("serves Spanish only", () => {
    expect(isLocaleEnabled("es")).toBe(true);
    expect(isLocaleEnabled("en")).toBe(false);
  });

  it("answers every /en path, the API included, as a Spanish 404", () => {
    for (const path of ["/en", "/en/", "/en/training", "/en/api/health"]) {
      expect(englishOffPath(path)).not.toBeNull();
    }
  });

  it("leaves Spanish paths alone", () => {
    for (const path of ["/", "/entrenamiento", "/api/health", "/enlaces"]) {
      expect(englishOffPath(path)).toBeNull();
    }
  });
});
