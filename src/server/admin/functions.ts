import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import {
  getRequest,
  setCookie,
  setResponseStatus,
} from "@tanstack/react-start/server";
import type { Range } from "@/lib/admin-range";
import { DEFAULT_RANGE, isRange } from "@/lib/admin-range";
import { COOKIE_MAX_AGE, OWNER_COOKIE } from "@/lib/pageview-gate";
import { parseServerEnv, safeParseServerEnv } from "../env";
import { adminCounts, adminOverview, adminTraffic } from "./dashboard";
import type { AdminAccess } from "./require-admin";
import { AdminForbiddenError, adminAccess } from "./require-admin";

/**
 * The /admin server functions: the only way the admin UI reads data. Each
 * one runs the same check (require-admin.ts); a call without an admin
 * session is a 403, from the UI or from curl alike.
 */

/** The /admin gate (route `beforeLoad`). An admin's visit also marks this
 * browser as an owner, so its later page views stay out of the stats. */
export const getAdminGate = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminAccess> => {
    const parsed = safeParseServerEnv(env);
    if (!parsed.success) {
      return "signed-out";
    }
    const access = await adminAccess(getRequest().headers, parsed.data);
    if (access === "denied") {
      setResponseStatus(403);
    }
    if (access === "admin") {
      setCookie(OWNER_COOKIE, "1", {
        path: "/",
        maxAge: COOKIE_MAX_AGE,
        httpOnly: true,
        secure: true,
        sameSite: "lax",
      });
    }
    return access;
  }
);

/**
 * Runs an admin read, and answers a refused one with HTTP 403. Start
 * serializes an error a function throws with a 200 of its own unless the
 * status is set here (curl sees the 403, the UI gets the error).
 */
async function asAdmin<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof AdminForbiddenError) {
      setResponseStatus(403);
    }
    throw error;
  }
}

/** The range off an untrusted payload; anything else is the default. */
function rangeOf(input: unknown): Range {
  const range =
    typeof input === "object" && input !== null && "range" in input
      ? input.range
      : null;
  return isRange(range) ? range : DEFAULT_RANGE;
}

/** The D1 cards: fast, and never behind the Cloudflare call. */
export const getAdminCounts = createServerFn({ method: "GET" })
  .validator((input: unknown) => ({ range: rangeOf(input) }))
  .handler(({ data }) =>
    asAdmin(() =>
      adminCounts(parseServerEnv(env), getRequest().headers, data.range)
    )
  );

/** Cloudflare Web Analytics: seconds on a cold call, so its own request. */
export const getAdminTraffic = createServerFn({ method: "GET" })
  .validator((input: unknown) => ({ range: rangeOf(input) }))
  .handler(({ data }) =>
    asAdmin(() =>
      adminTraffic(parseServerEnv(env), getRequest().headers, data.range)
    )
  );

export const getAdminOverview = createServerFn({ method: "GET" }).handler(() =>
  asAdmin(() => adminOverview(parseServerEnv(env), getRequest().headers))
);
