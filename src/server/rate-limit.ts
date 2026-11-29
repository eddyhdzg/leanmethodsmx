import { lt, sql } from "drizzle-orm";
import { getDb } from "./db";
import type { ServerEnv } from "./env";
import { rateLimits } from "./schema";

/**
 * Rate limits that run before anything else on an endpoint: before the body
 * is read, before Turnstile, before D1 sees the request's data. A request
 * they refuse costs nothing more.
 *
 * Two gates, in order:
 * 1. The Rate Limiting binding: cheap, but approximate and counted per
 *    Cloudflare location, so on its own a burst can pass it.
 * 2. A strict counter in D1: one row per route, address and fixed window,
 *    incremented atomically. D1 has one primary, so every request counts.
 *    A D1 row, not a Durable Object: the canary release uploads versions
 *    (`cf workers versions create`), which cannot carry a Durable Object
 *    class change.
 *
 * The key is the route and a SHA-256 of the address (an IPv6 address counts
 * by its /64), so neither the logs nor D1 ever hold the address itself.
 *
 * Production without the binding (or with one that throws) answers
 * "unavailable": it never runs unlimited. A preview logs it and goes on. If
 * D1 cannot count, the binding has already passed the request, so it goes
 * on under the binding's approximate limit rather than refuse every lead
 * while D1 is down.
 */

export interface RateLimitRule {
  /** The cheap first gate; missing, production refuses everything. */
  binding: RateLimit | undefined;
  /** Requests allowed per address and route in each window. */
  limit: number;
  /** The endpoint, part of the key: `/api/lead`. */
  route: string;
  windowMs: number;
}

/** "unavailable": production cannot count, so the caller answers 503. */
export type RateLimitVerdict = "allowed" | "limited" | "unavailable";

type Gate = "binding" | "counter";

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

function logVerdict(key: string, gate: Gate, verdict: RateLimitVerdict) {
  console.log(JSON.stringify({ event: "rate_limit", key, gate, verdict }));
}

/** Production cannot run unlimited; a preview logs and goes on. */
function cannotCount(
  env: Pick<ServerEnv, "DEPLOY_ENV">,
  key: string,
  gate: Gate
): RateLimitVerdict {
  const verdict = env.DEPLOY_ENV === "production" ? "unavailable" : "allowed";
  logVerdict(key, gate, verdict);
  return verdict;
}

/** The binding's answer; without one (or if it throws), `cannotCount`. */
async function bindingGate(
  env: Pick<ServerEnv, "DEPLOY_ENV">,
  binding: RateLimit | undefined,
  key: string
): Promise<RateLimitVerdict> {
  if (!binding) {
    return cannotCount(env, key, "binding");
  }
  try {
    const { success } = await binding.limit({ key });
    if (success) {
      return "allowed";
    }
    logVerdict(key, "binding", "limited");
    return "limited";
  } catch {
    return cannotCount(env, key, "binding");
  }
}

/** This window's count for the key, after counting this request. */
async function countRequest(
  d1: D1Database,
  key: string,
  windowMs: number,
  now: Date
): Promise<number> {
  const window = Math.floor(now.getTime() / windowMs);
  const [row] = await getDb(d1)
    .insert(rateLimits)
    .values({
      key: `${key}:${window}`,
      count: 1,
      expiresAt: new Date((window + 1) * windowMs).toISOString(),
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  return row?.count ?? Number.POSITIVE_INFINITY;
}

/**
 * Call first in a handler; go on only when it says "allowed". "limited" is a
 * 429, "unavailable" a 503.
 */
export async function limitFirst(
  env: Pick<ServerEnv, "DB" | "DEPLOY_ENV">,
  request: Request,
  rule: RateLimitRule,
  now: Date = new Date()
): Promise<RateLimitVerdict> {
  const key = await limitKey(request, rule.route);
  const first = await bindingGate(env, rule.binding, key);
  if (first !== "allowed") {
    return first;
  }
  try {
    const count = await countRequest(env.DB, key, rule.windowMs, now);
    const verdict = count <= rule.limit ? "allowed" : "limited";
    logVerdict(key, "counter", verdict);
    return verdict;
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
    return "allowed";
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
