import { lt, sql } from "drizzle-orm";
import { getDb } from "./db";
import type { ServerEnv } from "./env";
import { rateLimits } from "./schema";

/**
 * Rate limits that run before anything else on an endpoint: before the body
 * is read, before Turnstile, before D1 sees the request's data. A request
 * they refuse costs nothing more. Call `limitFirst`, then `limitStrictly`;
 * `null` from both means go on, anything else is the response to send.
 *
 * `limitFirst` has the shape of TC-25's shared helper (fix/auth-rate-limit-
 * first), so /api/lead can switch to that one as is once it lands on main;
 * `limitStrictly` stays.
 *
 * Keys are the route and a SHA-256 of the address (an IPv6 address counts by
 * its /64): no log line or D1 row ever holds the address.
 */

const RETRY_AFTER_S = 60;

/** Who the limits count: an IPv4 address, or the /64 an IPv6 one sits in. */
function clientAddress(request: Request): string | null {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip?.includes(":") || ip.includes(".")) {
    return ip;
  }
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [
    ...left,
    ...Array.from({ length: zeros }, () => "0"),
    ...right,
  ];
  const prefix = groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16));
  return `${prefix.join(":")}::/64`;
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

/** `route:hash`. A request without an address shares one key per route. */
async function limitKey(request: Request, route: string): Promise<string> {
  const address = clientAddress(request) ?? "no-address";
  return `${route}:${(await sha256(address)).slice(0, 32)}`;
}

type Gate = "binding" | "counter";

function logVerdict(key: string, gate: Gate, verdict: string): void {
  console.log(JSON.stringify({ event: "rate_limit", key, gate, verdict }));
}

function tooMany(retryAfterS: number): Response {
  return Response.json(
    { error: "rate-limited" },
    { status: 429, headers: { "retry-after": String(retryAfterS) } }
  );
}

/**
 * The cheap first gate: the Rate Limiting binding, approximate and counted
 * per Cloudflare location.
 * - No binding: production answers 503 rather than run unlimited (a config
 *   mistake the release smoke catches); a preview logs it and goes on.
 * - `limit()` throws: logged, and the request goes on everywhere, to
 *   `limitStrictly`'s D1 count, which still limits it. A binding that throws
 *   must not block every request, nor roll back every canary.
 */
export async function limitFirst(
  binding: RateLimit | undefined,
  request: Request,
  route: string,
  deployEnv: ServerEnv["DEPLOY_ENV"]
): Promise<Response | null> {
  const key = await limitKey(request, route);
  if (!binding) {
    console.error(
      JSON.stringify({
        event: "rate_limit",
        key,
        gate: "binding",
        verdict: "missing",
      })
    );
    return deployEnv === "production"
      ? Response.json({ error: "rate-limiter-unavailable" }, { status: 503 })
      : null;
  }
  try {
    const { success } = await binding.limit({ key });
    logVerdict(key, "binding", success ? "allowed" : "limited");
    return success ? null : tooMany(RETRY_AFTER_S);
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "rate_limit",
        key,
        gate: "binding",
        verdict: "failed",
        error: error instanceof Error ? error.name : "unknown",
      })
    );
    return null;
  }
}

export interface StrictLimit {
  /** Requests allowed per address and route in each window. */
  limit: number;
  windowMs: number;
}

/**
 * The strict count behind the binding: one D1 row per route, address and
 * fixed window, counted up atomically (D1 has one primary, so every request
 * counts). A D1 row, not a Durable Object: the canary release uploads
 * versions (`cf workers versions create`), which cannot carry a Durable
 * Object class change. If D1 cannot count, the binding has already let the
 * request by, so it goes on under that approximate limit rather than refuse
 * every request while D1 is down.
 */
export async function limitStrictly(
  d1: D1Database,
  request: Request,
  route: string,
  rule: StrictLimit,
  now: Date = new Date()
): Promise<Response | null> {
  const key = await limitKey(request, route);
  const window = Math.floor(now.getTime() / rule.windowMs);
  const ends = (window + 1) * rule.windowMs;
  try {
    const [row] = await getDb(d1)
      .insert(rateLimits)
      .values({
        key: `${key}:${window}`,
        count: 1,
        expiresAt: new Date(ends).toISOString(),
      })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count });
    const allowed = (row?.count ?? Number.POSITIVE_INFINITY) <= rule.limit;
    logVerdict(key, "counter", allowed ? "allowed" : "limited");
    return allowed
      ? null
      : tooMany(Math.max(1, Math.ceil((ends - now.getTime()) / 1000)));
  } catch {
    console.error(
      JSON.stringify({
        event: "rate_limit",
        key,
        gate: "counter",
        verdict: "allowed",
        degraded: true,
      })
    );
    return null;
  }
}

/** The production cron's sweep: rows of windows that have ended. */
export async function deleteExpiredRateLimits(
  d1: D1Database,
  now: Date
): Promise<void> {
  await getDb(d1)
    .delete(rateLimits)
    .where(lt(rateLimits.expiresAt, now.toISOString()));
}
