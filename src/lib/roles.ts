/**
 * The one definition of "admin" (eddyhdzg's packages/consts/src/roles.ts).
 * Admin is an email allowlist, so two entry points and nothing else:
 *
 *   `roleForEmail`  the ONLY place an address becomes a role
 *   `isAdminRole`   the ONLY place a role becomes a yes or no
 *
 * The allowlist is the ADMIN_EMAILS Worker secret (comma-separated), never a
 * list in this public repo. Only this file parses it: a second reader is how
 * two paths come to disagree about who is admin, silently.
 */
type AdminRole = "admin";

export type Role = AdminRole | "user";

const ADMIN_ROLE_SET: ReadonlySet<string> = new Set<AdminRole>(["admin"]);

/** Where the allowlist lives: the Worker env (src/server/env.ts). */
interface AllowlistSource {
  ADMIN_EMAILS?: string | undefined;
}

const normalize = (email: string) => email.trim().toLowerCase();

function adminEmails(source: AllowlistSource): ReadonlySet<string> {
  return new Set(
    (source.ADMIN_EMAILS ?? "")
      .split(",")
      .map(normalize)
      .filter((email) => email.length > 0)
  );
}

/** Does this role grant admin? A guard, so callers narrow without `as`. */
export function isAdminRole(
  role: string | null | undefined
): role is AdminRole {
  return typeof role === "string" && ADMIN_ROLE_SET.has(role);
}

/**
 * The role for an address. Case and spacing do not matter: a magic link
 * keeps the address as it was typed. An unset allowlist makes nobody admin.
 */
export function roleForEmail(email: string, source: AllowlistSource): Role {
  return adminEmails(source).has(normalize(email)) ? "admin" : "user";
}
