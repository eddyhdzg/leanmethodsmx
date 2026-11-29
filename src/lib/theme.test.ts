import { describe, expect, it } from "vitest";
import { THEME_SCRIPT } from "./theme";

describe("THEME_SCRIPT", () => {
  it("stays a tiny inline script", () => {
    expect(new TextEncoder().encode(THEME_SCRIPT).length).toBeLessThan(300);
  });

  it("applies dark only when stored, never from the system", () => {
    expect(THEME_SCRIPT).toContain('localStorage.getItem("theme")==="dark"');
    expect(THEME_SCRIPT).not.toContain("prefers-color-scheme");
    expect(THEME_SCRIPT).not.toContain("matchMedia");
  });
});
