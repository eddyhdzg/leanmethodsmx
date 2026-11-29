import { describe, expect, it } from "vitest";
import {
  ADMIN,
  authEnv,
  browserHeaders,
  OTHER,
  signIn,
} from "../../../test/auth-helpers";
import {
  AdminForbiddenError,
  adminAccess,
  hasSessionCookie,
  requireAdmin,
} from "./require-admin";

describe("hasSessionCookie", () => {
  it("reads both names Better Auth uses (HTTPS and dev)", () => {
    for (const name of [
      "better-auth.session_token",
      "__Secure-better-auth.session_token",
    ]) {
      expect(
        hasSessionCookie(new Headers({ cookie: `${name}=abc.def` })),
        name
      ).toBe(true);
    }
  });

  it("is no for no cookie or a cookie that only mentions the name", () => {
    expect(hasSessionCookie(new Headers())).toBe(false);
    expect(
      hasSessionCookie(
        new Headers({ cookie: "returnTo=better-auth.session_token" })
      )
    ).toBe(false);
  });
});

describe("adminAccess", () => {
  it("is signed out without a session, and never reads D1 for it", async () => {
    const { env } = authEnv();
    expect(await adminAccess(new Headers(), env)).toBe("signed-out");
    const forged = browserHeaders("better-auth.session_token=forged.value");
    expect(await adminAccess(forged, env)).toBe("signed-out");
  });

  it("is admin for an allowlisted session", async () => {
    const { env, sent } = authEnv();
    const cookie = await signIn(env, sent, ADMIN);
    expect(await adminAccess(browserHeaders(cookie), env)).toBe("admin");
  });

  it("is denied once the address leaves the allowlist", async () => {
    const { env, sent } = authEnv();
    const cookie = await signIn(env, sent, ADMIN);
    const narrower = authEnv({ ADMIN_EMAILS: OTHER }).env;
    expect(await adminAccess(browserHeaders(cookie), narrower)).toBe("denied");
  });

  it("is signed out when auth is not configured", async () => {
    const { env, sent } = authEnv();
    const cookie = await signIn(env, sent, ADMIN);
    const off = authEnv({ BETTER_AUTH_SECRET: undefined }).env;
    expect(await adminAccess(browserHeaders(cookie), off)).toBe("signed-out");
  });
});

describe("requireAdmin", () => {
  it("throws a 403 for anyone but an admin", async () => {
    const { env } = authEnv();
    const call = requireAdmin(new Headers(), env);
    await expect(call).rejects.toBeInstanceOf(AdminForbiddenError);
    await expect(call).rejects.toMatchObject({ status: 403 });
  });

  it("lets an admin through", async () => {
    const { env, sent } = authEnv();
    const cookie = await signIn(env, sent, ADMIN);
    await expect(
      requireAdmin(browserHeaders(cookie), env)
    ).resolves.toBeUndefined();
  });
});
