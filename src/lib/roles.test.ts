import { describe, expect, it } from "vitest";
import { isAdminRole, roleForEmail } from "./roles";

const env = { ADMIN_EMAILS: "owner@example.com, Partner@Example.com" };

describe("roleForEmail", () => {
  it("makes every listed address admin, whatever its case or spacing", () => {
    expect(roleForEmail("owner@example.com", env)).toBe("admin");
    expect(roleForEmail(" PARTNER@example.COM ", env)).toBe("admin");
  });

  it("makes everyone else a user", () => {
    expect(roleForEmail("someone@example.com", env)).toBe("user");
    expect(roleForEmail("owner@example.com.evil.test", env)).toBe("user");
  });

  it("makes nobody admin when the allowlist is unset or empty", () => {
    expect(roleForEmail("owner@example.com", {})).toBe("user");
    expect(roleForEmail("", { ADMIN_EMAILS: " , " })).toBe("user");
  });
});

describe("isAdminRole", () => {
  it("is yes only for an admin role", () => {
    expect(isAdminRole(roleForEmail("owner@example.com", env))).toBe(true);
    expect(isAdminRole("user")).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
  });
});
