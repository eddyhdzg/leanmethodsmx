import { and, asc, count, eq, gt, lt, sql } from "drizzle-orm";
import type { LeadRequest } from "@/lib/lead-schema";
import {
  HONEYPOT_FIELD,
  LEAD_TURNSTILE_ACTION,
  LeadRequestSchema,
} from "@/lib/lead-schema";
import { getDb } from "./db";
import type { ServerEnv } from "./env";
import { safeParseServerEnv } from "./env";
import { leadDelivery, sendLead } from "./lead-mail";
import type { Lead } from "./schema";
import { leads } from "./schema";
import { verifyTurnstile } from "./turnstile";

type Db = ReturnType<typeof getDb>;

/** Accepted leads per address in WINDOW_MS; the binding only counts a minute. */
const WINDOW_LIMIT = 5;
const WINDOW_MS = 10 * 60 * 1000;
/** The first send plus five retries. */
const MAX_ATTEMPTS = 6;
/** The cron leaves younger rows alone: their own request may still be sending. */
const RETRY_AFTER_MS = 60 * 1000;
const RETRY_BATCH = 10;

type LeadError =
  | "invalid"
  | "origin"
  | "rate_limited"
  | "verification"
  | "unavailable";

const NO_STORE = { "cache-control": "no-store" };
const COUNTRY = /^[A-Z]{2}$/u;
/** The limiter's key for requests that carry no address (local runs only). */
const NO_ADDRESS = "no-address";
/** Part of the limiter's key, as the shared limiter helper will key it. */
const ROUTE = "/api/lead";

function reply(status: number, error?: LeadError, fields?: string[]): Response {
  const body = error
    ? { ok: false, error, ...(fields ? { fields } : {}) }
    : { ok: true };
  return Response.json(body, { status, headers: NO_STORE });
}

function log(event: string, details: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ event, ...details }));
}

/**
 * A D1 failure for the logs. Drizzle's own message repeats the query with its
 * bound values, which are the visitor's data; the cause is D1's error alone.
 */
function dbError(error: unknown): string {
  if (error instanceof Error && error.cause instanceof Error) {
    return error.cause.message;
  }
  return error instanceof Error ? error.name : "unknown error";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function filledHoneypot(body: Record<string, unknown>): boolean {
  const value = body[HONEYPOT_FIELD];
  return typeof value === "string" && value.trim() !== "";
}

/** A browser always sends Origin on a cross-site POST: refuse other sites. */
function foreignOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin !== null && origin !== new URL(request.url).origin;
}

/**
 * Who the limits count: an IPv4 address, or the /64 an IPv6 address sits in
 * (one subscriber gets a whole /64, so per-address keys would let a bot
 * rotate). Null when the request carries no address, as in a local run.
 */
function addressKey(request: Request): string | null {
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

function countryOf(request: Request): string | null {
  const cf: unknown = request.cf;
  const country = isRecord(cf) ? cf.country : null;
  return typeof country === "string" && COUNTRY.test(country) ? country : null;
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

export interface LeadRequestOptions {
  /** Siteverify's fetch. Tests pass their own. */
  fetcher?: typeof fetch;
  now?: Date;
  /** The build's public VITE_TURNSTILE_SITE_KEY: no key, no widget. */
  siteKey: string | null;
  /**
   * `waitUntil` from cloudflare:workers. A visitor who closes the tab cancels
   * the request's own work; handed to it, the row and the email still finish.
   */
  waitUntil?: (work: Promise<unknown>) => void;
}

/**
 * Turnstile is enforced when the build shows the widget (a site key) and the
 * Worker holds the secret. Production declares the secret whenever the key
 * is set, so a deploy without it is refused; a preview missing it only logs.
 */
async function passesTurnstile(
  request: Request,
  env: ServerEnv,
  options: LeadRequestOptions,
  token: string | undefined
): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!(options.siteKey && secret)) {
    if (options.siteKey) {
      log("lead.turnstile_off", { reason: "no TURNSTILE_SECRET_KEY" });
    }
    return true;
  }
  const result = await verifyTurnstile({
    token,
    secret,
    remoteIp: request.headers.get("cf-connecting-ip"),
    hostname: new URL(request.url).hostname,
    action: LEAD_TURNSTILE_ACTION,
    fetcher: options.fetcher,
  });
  if (!result.success) {
    log("lead.turnstile_failed", { reason: result.reason });
  }
  return result.success;
}

/**
 * The first check, before the body is read or Turnstile asked: 5 requests a
 * minute per address (or IPv6 /64) on this route, so a flood gets 429, never
 * 400 or 403. Without the binding production refuses (503) instead of
 * running unlimited; a preview logs it and goes on.
 */
async function limitFirst(
  env: ServerEnv,
  address: string | null
): Promise<Response | null> {
  const limiter = env.LEAD_RATE_LIMITER;
  if (!limiter) {
    log("lead.limiter_missing", { deployEnv: env.DEPLOY_ENV });
    return env.DEPLOY_ENV === "production" ? reply(503, "unavailable") : null;
  }
  const key = `${ROUTE}:${address ?? NO_ADDRESS}`;
  const { success } = await limiter.limit({ key });
  return success ? null : reply(429, "rate_limited");
}

/**
 * Accepted leads from this address in the last 10 minutes, at most the limit.
 * Fails open: if D1 cannot answer, the insert decides what happens next.
 */
async function overWindowLimit(
  db: Db,
  ipHash: string,
  now: Date
): Promise<boolean> {
  try {
    const since = new Date(now.getTime() - WINDOW_MS).toISOString();
    const [row] = await db
      .select({ n: count() })
      .from(leads)
      .where(and(eq(leads.ipHash, ipHash), gt(leads.ts, since)));
    return (row?.n ?? 0) >= WINDOW_LIMIT;
  } catch (error) {
    log("lead.window_unreadable", { error: dbError(error) });
    return false;
  }
}

function newLead(
  data: LeadRequest,
  request: Request,
  env: ServerEnv,
  ipHash: string | null,
  now: Date
): Lead {
  return {
    id: crypto.randomUUID(),
    ts: now.toISOString(),
    name: data.name,
    email: data.email,
    phone: data.phone,
    company: data.company,
    role: data.role,
    city: data.city,
    program: data.program,
    message: data.message,
    page: new URL(data.page, request.url).href,
    locale: data.locale,
    country: countryOf(request),
    deployEnv: env.DEPLOY_ENV,
    ipHash,
    notified: false,
    attempts: 0,
  };
}

async function insertLead(db: Db, lead: Lead): Promise<boolean> {
  try {
    await db.insert(leads).values(lead);
    return true;
  } catch (error) {
    log("lead.insert_failed", { id: lead.id, error: dbError(error) });
    return false;
  }
}

/** One more send tried; `notified` once it went out. */
async function recordAttempt(db: Db, id: string, sent: boolean): Promise<void> {
  try {
    await db
      .update(leads)
      .set({ notified: sent, attempts: sql`${leads.attempts} + 1` })
      .where(eq(leads.id, id));
  } catch (error) {
    log("lead.update_failed", { id, sent, error: dbError(error) });
  }
}

/**
 * The row and the email at once, then the row's outcome. Either one keeps
 * the lead: a failed send leaves `notified` false for the cron, a failed
 * insert still sends. A preview's logged lead counts as kept (its log line
 * holds it whole, by design). Anything else the visitor hears about, and the
 * lead is logged whole so it can be recovered.
 */
async function storeAndSend(
  db: Db,
  env: ServerEnv,
  lead: Lead
): Promise<Response> {
  const [stored, outcome] = await Promise.all([
    insertLead(db, lead),
    sendLead(env, lead),
  ]);
  if (stored && outcome !== "logged") {
    await recordAttempt(db, lead.id, outcome === "sent");
  }
  const logged = outcome === "logged" && env.DEPLOY_ENV !== "production";
  if (!(stored || outcome === "sent" || logged)) {
    console.error(JSON.stringify({ event: "lead.unsaved", outcome, lead }));
    return reply(500, "unavailable");
  }
  log("lead.received", { id: lead.id, stored, outcome });
  return reply(200);
}

/**
 * POST /api/lead, in order: rate limit binding, 5 a minute per address or
 * IPv6 /64 (429; 503 in production without it) → JSON (400) → honeypot
 * (200, dropped) → another site's Origin (403) → schema (400) → Turnstile
 * (403) → 5 stored leads per address in 10 minutes (429) → D1 row and email
 * at once (kept alive with `waitUntil`) → `notified`.
 */
export async function handleLeadRequest(
  request: Request,
  env: ServerEnv,
  options: LeadRequestOptions
): Promise<Response> {
  const address = addressKey(request);
  const limited = await limitFirst(env, address);
  if (limited) {
    return limited;
  }
  const body = await readJson(request);
  if (!isRecord(body)) {
    return reply(400, "invalid");
  }
  if (filledHoneypot(body)) {
    log("lead.honeypot");
    return reply(200);
  }
  if (foreignOrigin(request)) {
    return reply(403, "origin");
  }
  const parsed = LeadRequestSchema.safeParse(body);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join("."));
    return reply(400, "invalid", [...new Set(fields)]);
  }
  const token = parsed.data.turnstileToken;
  if (!(await passesTurnstile(request, env, options, token))) {
    return reply(403, "verification");
  }
  const db = getDb(env.DB);
  const now = options.now ?? new Date();
  const ipHash = address ? await sha256(address) : null;
  if (ipHash && (await overWindowLimit(db, ipHash, now))) {
    return reply(429, "rate_limited");
  }
  const work = storeAndSend(
    db,
    env,
    newLead(parsed.data, request, env, ipHash, now)
  );
  options.waitUntil?.(work);
  return await work;
}

export interface RetrySummary {
  due: number;
  sent: number;
  skipped: string | null;
}

/**
 * The cron (every 15 minutes, production only): sends the production leads
 * whose email failed, oldest first, until each went out or used its
 * attempts. Preview rows share the table and are never touched. With no
 * inbox to send to it waits, so the leads go out once one is configured.
 */
export async function retryPendingLeads(
  env: ServerEnv,
  now: Date = new Date()
): Promise<RetrySummary> {
  if (env.DEPLOY_ENV !== "production") {
    return { due: 0, sent: 0, skipped: "not production" };
  }
  const delivery = leadDelivery(env);
  if (delivery.mode === "log") {
    log("lead.retry_skipped", { reason: delivery.reason });
    return { due: 0, sent: 0, skipped: delivery.reason };
  }
  const db = getDb(env.DB);
  const cutoff = new Date(now.getTime() - RETRY_AFTER_MS).toISOString();
  const due = await db
    .select()
    .from(leads)
    .where(
      and(
        eq(leads.deployEnv, "production"),
        eq(leads.notified, false),
        lt(leads.attempts, MAX_ATTEMPTS),
        lt(leads.ts, cutoff)
      )
    )
    .orderBy(asc(leads.ts))
    .limit(RETRY_BATCH);
  const outcomes = await Promise.all(
    due.map(async (lead) => {
      const outcome = await sendLead(env, lead);
      await recordAttempt(db, lead.id, outcome === "sent");
      return outcome;
    })
  );
  const sent = outcomes.filter((outcome) => outcome === "sent").length;
  log("lead.retry", { due: due.length, sent });
  return { due: due.length, sent, skipped: null };
}

/** The Worker's `scheduled` handler (src/server.ts). */
export async function runScheduledRetry(source: unknown): Promise<void> {
  const parsed = safeParseServerEnv(source);
  if (!parsed.success) {
    console.error(
      JSON.stringify({
        event: "lead.retry_env_invalid",
        error: parsed.error.message,
      })
    );
    return;
  }
  await retryPendingLeads(parsed.data);
}
