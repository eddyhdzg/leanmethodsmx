import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "./db";
import { parseServerEnv } from "./env";
import { handleLeadRequest, retryPendingLeads } from "./leads";
import { leads } from "./schema";

// Against the local D1 with the shipped migrations (test/apply-migrations.ts).
// Email, the rate limiter and siteverify are stand-ins, so no test sends mail
// or depends on the clock of a real limiter.

const base = parseServerEnv(env);
const db = getDb(base.DB);

const NOW = new Date("2026-11-29T16:00:00.000Z");
const LATER = new Date(NOW.getTime() + 2 * 60 * 1000);
const HOST = "leanmethodsmx.eddyhdzg.workers.dev";
const SHA256_HEX = /^[0-9a-f]{64}$/u;

const VALID = {
  name: "Ana López",
  email: "ana@example.com",
  phone: "+52 81 5555 0100",
  company: "Acme",
  role: "Gerente de calidad",
  city: "Monterrey",
  program: "black-belt",
  message: "Hola, nos interesa un grupo.",
  consent: true,
  website: "",
  page: "/contacto",
  locale: "es",
  turnstileToken: "token-from-the-widget",
};

function fakeMailer(fail = false) {
  const sent: EmailMessageBuilder[] = [];
  const mailer = {
    send(message: EmailMessage | EmailMessageBuilder) {
      if (fail) {
        return Promise.reject(new Error("E_DELIVERY_FAILED"));
      }
      if ("subject" in message) {
        sent.push(message);
      }
      return Promise.resolve({ messageId: "test" });
    },
  };
  return { mailer, sent };
}

const allow = { limit: () => Promise.resolve({ success: true }) };
const deny = { limit: () => Promise.resolve({ success: false }) };

/** Siteverify that accepts the widget's token for this host and action. */
const siteverifyPass: typeof fetch = () =>
  Promise.resolve(
    Response.json({
      success: true,
      hostname: HOST,
      action: "lead",
      "error-codes": [],
    })
  );
const siteverifyFail: typeof fetch = () =>
  Promise.resolve(
    Response.json({ success: false, "error-codes": ["invalid-input-response"] })
  );

/** Production with every feature on; `overrides` takes one away. */
function production(
  mailer: ReturnType<typeof fakeMailer>["mailer"],
  overrides: Record<string, unknown> = {}
) {
  return parseServerEnv({
    ...base,
    DEPLOY_ENV: "production",
    EMAIL: mailer,
    LEAD_RECIPIENT: "inbox@example.com",
    LEAD_BCC: "backup@example.com",
    TURNSTILE_SECRET_KEY: "the-secret",
    LEAD_RATE_LIMITER: allow,
    ...overrides,
  });
}

let address = 0;
/** A request from its own address unless one is given. */
function post(body: unknown, headers: Record<string, string> = {}): Request {
  address += 1;
  return new Request(`https://${HOST}/api/lead`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": `198.51.100.${address}`,
      origin: `https://${HOST}`,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const OPTIONS = { siteKey: "the-site-key", fetcher: siteverifyPass, now: NOW };

async function rows() {
  return await db.select().from(leads);
}

beforeEach(async () => {
  await base.DB.prepare("DELETE FROM leads").run();
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Six leads one after another (each count must see the rows before it). */
async function sixLeads(
  addresses: string[],
  prod: ReturnType<typeof production>,
  options = OPTIONS
): Promise<number[]> {
  return await addresses.reduce<Promise<number[]>>(async (previous, ip) => {
    const done = await previous;
    const response = await handleLeadRequest(
      post(VALID, { "cf-connecting-ip": ip }),
      prod,
      options
    );
    return [...done, response.status];
  }, Promise.resolve([]));
}

/** The binding's count per key, without its wall-clock minute. */
function countingLimiter(limit: number) {
  const counts = new Map<string, number>();
  return {
    counts,
    limit({ key }: RateLimitOptions) {
      const seen = (counts.get(key) ?? 0) + 1;
      counts.set(key, seen);
      return Promise.resolve({ success: seen <= limit });
    },
  };
}

/** An IPv6 /64 no other test (or earlier run) has used. */
function freshNetwork(): string {
  const [a = 0, b = 0] = crypto.getRandomValues(new Uint16Array(2));
  return `2001:db8:${a.toString(16)}:${b.toString(16)}::1`;
}

const ELEVEN_FAILED_TOKENS_THEN_LIMITED = [
  403, 403, 403, 403, 403, 429, 429, 429, 429, 429, 429,
];

describe("POST /api/lead", () => {
  it("stores a valid lead, emails it and marks it notified", async () => {
    const { mailer, sent } = fakeMailer();
    const response = await handleLeadRequest(
      post(VALID),
      production(mailer),
      OPTIONS
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    const [row] = await rows();
    expect(row).toMatchObject({
      name: "Ana López",
      email: "ana@example.com",
      program: "black-belt",
      page: `https://${HOST}/contacto`,
      locale: "es",
      deployEnv: "production",
      notified: true,
      attempts: 1,
    });
    expect(row?.ipHash).toMatch(SHA256_HEX);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: "inbox@example.com",
      bcc: "backup@example.com",
      replyTo: "ana@example.com",
      subject: "Nuevo contacto: Black Belt · Ana López",
    });
  });

  it("answers 400 with the fields at fault and stores nothing", async () => {
    const { mailer, sent } = fakeMailer();
    const response = await handleLeadRequest(
      post({ ...VALID, email: "ana@", consent: false }),
      production(mailer),
      OPTIONS
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "invalid",
      fields: ["email", "consent"],
    });
    expect(await rows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("answers 400 to a body that is not JSON", async () => {
    const { mailer } = fakeMailer();
    const response = await handleLeadRequest(
      post("name=Ana"),
      production(mailer),
      OPTIONS
    );
    expect(response.status).toBe(400);
  });

  it("drops a filled honeypot with a 200: no row, no email", async () => {
    const { mailer, sent } = fakeMailer();
    const response = await handleLeadRequest(
      post({ ...VALID, website: "https://spam.example" }),
      production(mailer),
      OPTIONS
    );
    expect(response.status).toBe(200);
    expect(await rows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("limits first: the 11th request in a minute is a 429 even with a bad token", async () => {
    const { mailer, sent } = fakeMailer();
    const limiter = countingLimiter(5);
    const ip = "203.0.113.77";
    const statuses = await sixLeads(
      Array.from({ length: 11 }, () => ip),
      production(mailer, { LEAD_RATE_LIMITER: limiter }),
      { ...OPTIONS, fetcher: siteverifyFail }
    );
    // Five failed Turnstile checks, then the limiter, before Turnstile.
    expect(statuses).toEqual(ELEVEN_FAILED_TOKENS_THEN_LIMITED);
    expect([...limiter.counts.keys()]).toEqual([`/api/lead:${ip}`]);
    expect(sent).toEqual([]);
    expect(await rows()).toEqual([]);
  });

  it("does the same with the real binding from cloudflare.config.ts", async () => {
    // The binding counts in wall-clock minutes: start clear of a boundary.
    const intoMinute = Date.now() % 60_000;
    if (intoMinute > 50_000) {
      await new Promise((resolve) => setTimeout(resolve, 60_100 - intoMinute));
    }
    const { mailer } = fakeMailer();
    const statuses = await sixLeads(
      Array.from({ length: 11 }, () => freshNetwork()),
      production(mailer, { LEAD_RATE_LIMITER: base.LEAD_RATE_LIMITER }),
      { ...OPTIONS, fetcher: siteverifyFail }
    );
    // Every request from its own /64: none is limited.
    expect(statuses).toEqual(Array.from({ length: 11 }, () => 403));
    const network = freshNetwork();
    const same = await sixLeads(
      Array.from({ length: 11 }, () => network),
      production(mailer, { LEAD_RATE_LIMITER: base.LEAD_RATE_LIMITER }),
      { ...OPTIONS, fetcher: siteverifyFail }
    );
    expect(same).toEqual(ELEVEN_FAILED_TOKENS_THEN_LIMITED);
  }, 20_000);

  it("limits before reading the body: a limited flood never sees a 400", async () => {
    const { mailer } = fakeMailer();
    const response = await handleLeadRequest(
      post("not json"),
      production(mailer, { LEAD_RATE_LIMITER: deny }),
      OPTIONS
    );
    expect(response.status).toBe(429);
  });

  it("refuses in production without the binding, and goes on in a preview", async () => {
    const { mailer } = fakeMailer();
    const missing = await handleLeadRequest(
      post(VALID),
      production(mailer, { LEAD_RATE_LIMITER: undefined }),
      OPTIONS
    );
    expect(missing.status).toBe(503);
    expect(await rows()).toEqual([]);
    const preview = await handleLeadRequest(
      post(VALID),
      production(mailer, {
        LEAD_RATE_LIMITER: undefined,
        DEPLOY_ENV: "preview",
      }),
      OPTIONS
    );
    expect(preview.status).toBe(200);
  });

  it("answers 429 when the rate limiter says no", async () => {
    const { mailer, sent } = fakeMailer();
    const response = await handleLeadRequest(
      post(VALID),
      production(mailer, { LEAD_RATE_LIMITER: deny }),
      OPTIONS
    );
    expect(response.status).toBe(429);
    expect(await rows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("answers 403 to a failed or missing Turnstile token: no row, no email", async () => {
    const { mailer, sent } = fakeMailer();
    const failed = await handleLeadRequest(post(VALID), production(mailer), {
      ...OPTIONS,
      fetcher: siteverifyFail,
    });
    expect(failed.status).toBe(403);
    const { turnstileToken: _omitted, ...tokenless } = VALID;
    const missing = await handleLeadRequest(
      post(tokenless),
      production(mailer),
      OPTIONS
    );
    expect(missing.status).toBe(403);
    expect(await rows()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("answers 403 to a post from another site", async () => {
    const { mailer } = fakeMailer();
    const response = await handleLeadRequest(
      post(VALID, { origin: "https://elsewhere.example" }),
      production(mailer),
      OPTIONS
    );
    expect(response.status).toBe(403);
    expect(await rows()).toEqual([]);
  });

  it("answers 429 to a sixth lead from one address within 10 minutes", async () => {
    const { mailer } = fakeMailer();
    const prod = production(mailer);
    const same = { "cf-connecting-ip": "203.0.113.50" };
    const statuses = await sixLeads(
      Array.from({ length: 6 }, () => same["cf-connecting-ip"]),
      prod
    );
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    const elevenMinutesLater = new Date(NOW.getTime() + 11 * 60 * 1000);
    const next = await handleLeadRequest(post(VALID, same), prod, {
      ...OPTIONS,
      now: elevenMinutesLater,
    });
    expect(next.status).toBe(200);
  });

  it("does not ask for a token when the build has no Turnstile site key", async () => {
    const { mailer } = fakeMailer();
    const { turnstileToken: _omitted, ...tokenless } = VALID;
    const response = await handleLeadRequest(
      post(tokenless),
      production(mailer),
      { ...OPTIONS, siteKey: null }
    );
    expect(response.status).toBe(200);
  });

  it("keeps the lead when the email fails, and the cron sends it", async () => {
    const failing = fakeMailer(true);
    const response = await handleLeadRequest(
      post(VALID),
      production(failing.mailer),
      OPTIONS
    );
    // The visitor is done: the lead is safe in D1.
    expect(response.status).toBe(200);
    const [stored] = await rows();
    expect(stored).toMatchObject({ notified: false, attempts: 1 });

    const working = fakeMailer();
    const summary = await retryPendingLeads(production(working.mailer), LATER);
    expect(summary).toEqual({ due: 1, sent: 1, skipped: null });
    expect(working.sent[0]?.replyTo).toBe("ana@example.com");
    const [retried] = await rows();
    expect(retried).toMatchObject({ notified: true, attempts: 2 });
  });

  it("still emails when D1 is down, and fails only when both do", async () => {
    const broken = {
      prepare() {
        throw new Error("D1 is down");
      },
    };
    const working = fakeMailer();
    const sent = await handleLeadRequest(
      post(VALID),
      production(working.mailer, { DB: broken }),
      OPTIONS
    );
    expect(sent.status).toBe(200);
    expect(working.sent).toHaveLength(1);

    const failing = fakeMailer(true);
    const lost = await handleLeadRequest(
      post(VALID),
      production(failing.mailer, { DB: broken }),
      OPTIONS
    );
    expect(lost.status).toBe(500);

    // Production with no inbox and no D1 has kept nothing: say so.
    const nowhere = await handleLeadRequest(
      post(VALID),
      production(working.mailer, { DB: broken, LEAD_RECIPIENT: undefined }),
      OPTIONS
    );
    expect(nowhere.status).toBe(500);
    // A preview's log line is where its leads go, by design.
    const previewLog = await handleLeadRequest(
      post(VALID),
      production(working.mailer, { DB: broken, DEPLOY_ENV: "preview" }),
      OPTIONS
    );
    expect(previewLog.status).toBe(200);
  });

  it("counts an IPv6 address by its /64, so rotating within it does not help", async () => {
    const { mailer } = fakeMailer();
    const rotating = Array.from(
      { length: 6 },
      (_, i) => `2001:db8:1:2:${i.toString(16)}::${i + 1}`
    );
    expect(await sixLeads(rotating, production(mailer))).toEqual([
      200, 200, 200, 200, 200, 429,
    ]);
  });

  it("hands the row and the email to waitUntil, so a closed tab cannot cancel them", async () => {
    const { mailer, sent } = fakeMailer();
    const kept: Promise<unknown>[] = [];
    const response = await handleLeadRequest(post(VALID), production(mailer), {
      ...OPTIONS,
      waitUntil: (work) => kept.push(work),
    });
    expect(response.status).toBe(200);
    expect(kept).toHaveLength(1);
    await Promise.all(kept);
    expect(sent).toHaveLength(1);
  });

  it("stores a request without an address with no hash, not a placeholder", async () => {
    const { mailer } = fakeMailer();
    const request = post(VALID);
    request.headers.delete("cf-connecting-ip");
    const response = await handleLeadRequest(
      request,
      production(mailer),
      OPTIONS
    );
    expect(response.status).toBe(200);
    const [row] = await rows();
    expect(row?.ipHash).toBeNull();
  });

  it("keeps the visitor's data out of a D1 failure's log line", async () => {
    const logged: string[] = [];
    vi.spyOn(console, "log").mockImplementation((line: unknown) => {
      logged.push(String(line));
    });
    const broken = {
      prepare() {
        throw new Error("D1 is down");
      },
    };
    const { mailer } = fakeMailer();
    await handleLeadRequest(
      post(VALID),
      production(mailer, { DB: broken }),
      OPTIONS
    );
    const failure = logged.find((line) => line.includes("lead.insert_failed"));
    expect(failure).toBeDefined();
    expect(failure).not.toContain("ana@example.com");
    expect(failure).not.toContain("Ana López");
  });

  it("only logs a preview's lead, even with the real inboxes bound by mistake", async () => {
    const { mailer, sent } = fakeMailer();
    const preview = production(mailer, { DEPLOY_ENV: "preview" });
    const response = await handleLeadRequest(post(VALID), preview, OPTIONS);
    expect(response.status).toBe(200);
    expect(sent).toEqual([]);
    const [row] = await rows();
    expect(row).toMatchObject({
      deployEnv: "preview",
      notified: false,
      attempts: 0,
    });
  });
});

describe("retryPendingLeads", () => {
  async function insert(values: Partial<typeof leads.$inferInsert>) {
    const id = crypto.randomUUID();
    await db.insert(leads).values({
      id,
      ts: NOW.toISOString(),
      name: "Luis",
      email: "luis@example.com",
      program: "green-belt",
      page: `https://${HOST}/contacto`,
      locale: "es",
      deployEnv: "production",
      attempts: 1,
      ...values,
    });
    return id;
  }

  async function row(id: string) {
    const [found] = await db.select().from(leads).where(eq(leads.id, id));
    return found;
  }

  it("never runs outside production", async () => {
    const { mailer, sent } = fakeMailer();
    await insert({});
    const summary = await retryPendingLeads(
      production(mailer, { DEPLOY_ENV: "preview" }),
      LATER
    );
    expect(summary.skipped).toBe("not production");
    expect(sent).toEqual([]);
  });

  it("waits while there is no inbox to send to", async () => {
    const { mailer, sent } = fakeMailer();
    const id = await insert({ attempts: 0 });
    const summary = await retryPendingLeads(
      production(mailer, { LEAD_RECIPIENT: undefined }),
      LATER
    );
    expect(summary.skipped).toBe("LEAD_RECIPIENT is not set");
    expect(sent).toEqual([]);
    expect(await row(id)).toMatchObject({ notified: false, attempts: 0 });
  });

  it("sends production rows only, leaves fresh ones, stops after six tries", async () => {
    const { mailer, sent } = fakeMailer();
    const due = await insert({});
    const preview = await insert({ deployEnv: "preview" });
    const spent = await insert({ attempts: 6 });
    const fresh = await insert({ ts: LATER.toISOString() });
    const summary = await retryPendingLeads(production(mailer), LATER);
    expect(summary).toEqual({ due: 1, sent: 1, skipped: null });
    expect(sent).toHaveLength(1);
    expect(await row(due)).toMatchObject({ notified: true, attempts: 2 });
    expect(await row(preview)).toMatchObject({ notified: false, attempts: 1 });
    expect(await row(spent)).toMatchObject({ notified: false, attempts: 6 });
    expect(await row(fresh)).toMatchObject({ notified: false, attempts: 1 });
  });

  it("counts a failed retry and tries again next time", async () => {
    const failing = fakeMailer(true);
    const id = await insert({});
    const summary = await retryPendingLeads(production(failing.mailer), LATER);
    expect(summary).toEqual({ due: 1, sent: 0, skipped: null });
    expect(await row(id)).toMatchObject({ notified: false, attempts: 2 });
  });
});
