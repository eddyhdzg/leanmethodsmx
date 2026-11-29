import { getSessionCookie } from "better-auth/cookies";
import { isAdminRole, roleForEmail } from "@/lib/roles";
import { createAuth } from "../auth";
import type { ServerEnv } from "../env";

/** What /admin may conclude about a request. */
export type AdminAccess = "admin" | "denied" | "signed-out";

/**
 * Is a Better Auth session cookie on this request? It is
 * `__Secure-better-auth.session_token` on HTTPS builds and
 * `better-auth.session_token` on `pnpm dev`; Better Auth's reader takes
 * both. Reading one name only made every live session look signed out
 * (eddyhdzg landmine), so require-admin.test.ts pins both.
 */
export function hasSessionCookie(headers: Headers): boolean {
  return getSessionCookie(headers) !== null;
}

/**
 * session, then roleForEmail, then isAdminRole: the only admin check, for the
 * /admin gate and every admin server function alike. No cookie means signed
 * out without a database read. Anything that fails reads as signed out.
 */
export async function adminAccess(
  headers: Headers,
  env: ServerEnv
): Promise<AdminAccess> {
  const secret = env.BETTER_AUTH_SECRET;
  if (!(secret && hasSessionCookie(headers))) {
    return "signed-out";
  }
  try {
    const auth = createAuth({ ...env, BETTER_AUTH_SECRET: secret });
    const session = await auth.api.getSession({ headers });
    if (!session) {
      return "signed-out";
    }
    return isAdminRole(roleForEmail(session.user.email, env))
      ? "admin"
      : "denied";
  } catch (error) {
    console.error("admin session check failed", String(error));
    return "signed-out";
  }
}

/** An admin call without an admin session. Start answers it with a 403. */
export class AdminForbiddenError extends Error {
  readonly status = 403;

  constructor() {
    super("forbidden");
    this.name = "AdminForbiddenError";
  }
}

/** The first line of every admin server function. */
export async function requireAdmin(
  headers: Headers,
  env: ServerEnv
): Promise<void> {
  if ((await adminAccess(headers, env)) !== "admin") {
    throw new AdminForbiddenError();
  }
}
