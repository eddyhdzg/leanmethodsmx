import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "./db";
import { parseServerEnv } from "./env";
import { handleLeadRequest, retryPendingLeads } from "./leads";
import { leads, rateLimits } from "./schema";
import { TURNSTILE_TEST_SECRET } from "./turnstile";

// Against the local D1 with the shipped migrations (test/apply-migrations.ts).
// Email, the rate limiter and siteverify are stand-ins, so no test sends mail
// or depends on the clock of a real limiter.

const base = parseServerEnv(env);
const db = getDb(base.DB);

const NOW = new Date("2026-11-29T16:00:00.000Z");
const LATER = new Date(NOW.getTime() + 2 * 60 * 1000);
const HOST = "leanmethodsmx.eddyhdzg.workers.dev";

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

// A binding that lets everything through, so the strict D1 count is the one
// that decides. Never one that always refuses: limits are tested for real.
const allow = { limit: () => Promise.resolve({ success: true }) };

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
  await base.DB.prepare("DELETE FROM rate_limits").run();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Leads one after another (each count must see the ones before it). */
async function sixLeads(
  addresses: string[],
  prod: ReturnType<typeof production>,
  options = OPTIONS,
  body: unknown = VALID
): Promise<number[]> {
  return await addresses.reduce<Promise<number[]>>(async (previous, ip) => {
    const done = await previous;
    const response = await handleLeadRequest(
      post(body, { "cf-connecting-ip": ip }),
      prod,
      options
    );
    return [...done, response.status];
  }, Promise.resolve([]));
}

/** Siteverify that refuses every token, and counts how often it was asked. */
function countedSiteverify() {
  const calls = { count: 0 };
  const fetcher: typeof fetch = (input, init) => {
    calls.count += 1;
    return siteverifyFail(input, init);
  };
  return { calls, fetcher };
}

/** The real binding counts in wall-clock minutes: start clear of a boundary. */
async function clearOfMinuteBoundary() {
  const intoMinute = Date.now() % 60_000;
  if (intoMinute > 50_000) {
    await new Promise((resolve) => setTimeout(resolve, 60_100 - intoMinute));
  }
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
      ts: NOW.toISOString(),
      name: "Ana López",
      email: "ana@example.com",
      phone: "+52 81 5555 0100",
      company: "Acme",
      role: "Gerente de calidad",
      city: "Monterrey",
      program: "black-belt",
      message: "Hola, nos interesa un grupo.",
      page: `https://${HOST}/contacto`,
      locale: "es",
      // A request built here has no `cf`: no country, never a placeholder.
      country: null,
      deployEnv: "production",
      notified: true,
      attempts: 1,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: "inbox@example.com",
      bcc: "backup@example.com",
      replyTo: "ana@example.com",
      subject: "Nuevo contacto: Black Belt · Ana López",
    });
    // The email carries every field the visitor filled.
    for (const field of [
      VALID.name,
      VALID.email,
      VALID.phone,
      VALID.company,
      VALID.role,
      VALID.city,
      VALID.message,
    ]) {
      expect(sent[0]?.text).toContain(field);
    }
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

  it("limits first: over the limit a bad token gets 429, and Turnstile is never asked", async () => {
    // Through the real path: the binding cloudflare.config.ts declares, then
    // the D1 count.
    await clearOfMinuteBoundary();
    const { mailer, sent } = fakeMailer();
    const siteverify = countedSiteverify();
    const statuses = await sixLeads(
      Array.from({ length: 11 }, () => "203.0.113.77"),
      production(mailer, { LEAD_RATE_LIMITER: base.LEAD_RATE_LIMITER }),
      { ...OPTIONS, fetcher: siteverify.fetcher }
    );
    expect(statuses).toEqual(ELEVEN_FAILED_TOKENS_THEN_LIMITED);
    expect(siteverify.calls.count).toBe(5);
    expect(sent).toEqual([]);
    expect(await rows()).toEqual([]);
  }, 20_000);

  it("backs the binding with a strict D1 count: a 6th request in 10 minutes is a 429 even when the binding lets it by", async () => {
    const { mailer } = fakeMailer();
    const siteverify = countedSiteverify();
    const statuses = await sixLeads(
      Array.from({ length: 6 }, () => "203.0.113.78"),
      production(mailer),
      { ...OPTIONS, fetcher: siteverify.fetcher }
    );
    expect(statuses).toEqual([403, 403, 403, 403, 403, 429]);
    expect(siteverify.calls.count).toBe(5);
    const [counter] = await db.select().from(rateLimits);
    expect(counter?.count).toBe(6);
  });

  it("limits before reading the body: junk counts too, then gets 429, not 400", async () => {
    const { mailer } = fakeMailer();
    const statuses = await sixLeads(
      Array.from({ length: 6 }, () => "203.0.113.79"),
      production(mailer),
      OPTIONS,
      "not json"
    );
    expect(statuses).toEqual([400, 400, 400, 400, 400, 429]);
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

  it("refuses a bad token, or none, in production when the Worker lost its Turnstile secret: 403, no row, no email", async () => {
    // Every build has DEV false; vitest runs with it true.
    vi.stubEnv("DEV", false);
    const errors = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const { mailer, sent } = fakeMailer();
    // Siteverify would take any token, so the 403 is the missing secret's.
    const asked = { count: 0 };
    const wouldPass: typeof fetch = (input, init) => {
      asked.count += 1;
      return siteverifyPass(input, init);
    };
    const lost = production(mailer, { TURNSTILE_SECRET_KEY: undefined });
    const options = { ...OPTIONS, fetcher: wouldPass };
    const forged = await handleLeadRequest(
      post({ ...VALID, turnstileToken: "forged" }),
      lost,
      options
    );
    expect(forged.status).toBe(403);
    expect(await forged.json()).toEqual({ ok: false, error: "verification" });
    const { turnstileToken: _omitted, ...tokenless } = VALID;
    const missing = await handleLeadRequest(post(tokenless), lost, options);
    expect(missing.status).toBe(403);
    expect(asked.count).toBe(0);
    expect(await rows()).toEqual([]);
    expect(sent).toEqual([]);
    expect(errors).toHaveBeenCalledWith(
      JSON.stringify({
        event: "lead.turnstile_failed",
        reason: "no TURNSTILE_SECRET_KEY",
      })
    );
  });

  it("still takes a lead without the Turnstile secret on `pnpm dev`, and logs that the check is off", async () => {
    // `pnpm dev` runs as DEPLOY_ENV production as well (cloudflare.config.ts
    // says preview only for a Preview build or a PR_NUMBER). Vite's DEV flag
    // is what tells it from a deployed Worker, so a laptop without the
    // secret can still send the form; no build ever has DEV on.
    vi.stubEnv("DEV", true);
    const logs = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { mailer, sent } = fakeMailer();
    const siteverify = countedSiteverify();
    const response = await handleLeadRequest(
      post({ ...VALID, turnstileToken: "forged" }),
      production(mailer, { TURNSTILE_SECRET_KEY: undefined }),
      { ...OPTIONS, fetcher: siteverify.fetcher }
    );
    expect(response.status).toBe(200);
    expect(siteverify.calls.count).toBe(0);
    expect(await rows()).toHaveLength(1);
    expect(sent).toHaveLength(1);
    expect(logs).toHaveBeenCalledWith(
      JSON.stringify({
        event: "lead.turnstile_off",
        reason: "no TURNSTILE_SECRET_KEY",
      })
    );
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
    // Nor in a deployed Worker without the secret: no widget, nothing to
    // check, so a missing secret never refuses a build without the key.
    vi.stubEnv("DEV", false);
    const keyless = await handleLeadRequest(
      post(tokenless),
      production(mailer, { TURNSTILE_SECRET_KEY: undefined }),
      { ...OPTIONS, siteKey: null }
    );
    expect(keyless.status).toBe(200);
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

  it("never writes a name, email, phone or message to any log", async () => {
    const lines: string[] = [];
    const methods: ("log" | "info" | "warn" | "error" | "debug")[] = [
      "log",
      "info",
      "warn",
      "error",
      "debug",
    ];
    for (const method of methods) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        lines.push(
          args
            .map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg)))
            .join(" ")
        );
      });
    }
    const broken = {
      prepare() {
        throw new Error("D1 is down");
      },
    };
    const working = fakeMailer().mailer;
    const failing = fakeMailer(true).mailer;
    const scenarios = [
      production(working),
      production(failing),
      production(failing, { DB: broken }),
      production(working, { DB: broken, LEAD_RECIPIENT: undefined }),
      production(working, { DEPLOY_ENV: "preview" }),
      production(working, {
        DEPLOY_ENV: "preview",
        LEAD_TEST_RECIPIENT: "qa@example.com",
      }),
      production(working, { EMAIL: undefined }),
    ];
    const statuses = await scenarios.reduce<Promise<number[]>>(
      async (previous, scenario) => {
        const done = await previous;
        const response = await handleLeadRequest(
          post(VALID),
          scenario,
          OPTIONS
        );
        return [...done, response.status];
      },
      Promise.resolve([])
    );
    // Sent, kept for the cron, lost (500), lost (500), logged, test inbox,
    // logged without the binding (stored, so 200).
    expect(statuses).toEqual([200, 200, 500, 500, 200, 200, 200]);
    const everything = lines.join("\n");
    expect(lines.length).toBeGreaterThan(0);
    for (const secret of [
      VALID.name,
      VALID.email,
      VALID.phone,
      VALID.message,
      VALID.company,
      VALID.role,
    ]) {
      expect(everything).not.toContain(secret);
    }
    expect(everything).not.toContain("198.51.100.");
  });

  it("sends a preview's lead only to the test inbox, even with the real inboxes bound by mistake", async () => {
    const { mailer, sent } = fakeMailer();
    const preview = production(mailer, {
      DEPLOY_ENV: "preview",
      LEAD_TEST_RECIPIENT: "qa@example.com",
    });
    const response = await handleLeadRequest(post(VALID), preview, OPTIONS);
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("qa@example.com");
    expect(sent[0]).not.toHaveProperty("bcc");
    const [row] = await rows();
    expect(row).toMatchObject({ deployEnv: "preview", notified: true });
  });

  it("verifies a preview's lead with Turnstile's test secret, never production's", async () => {
    // What siteverify answers for the always-pass test keys.
    const secrets: string[] = [];
    const testVerdict: typeof fetch = (_input, init) => {
      secrets.push(
        new URLSearchParams(String(init?.body ?? "")).get("secret") ?? ""
      );
      return Promise.resolve(
        Response.json({
          success: true,
          hostname: "example.com",
          "error-codes": [],
        })
      );
    };
    const { mailer, sent } = fakeMailer();
    const preview = production(mailer, {
      DEPLOY_ENV: "preview",
      LEAD_TEST_RECIPIENT: "qa@example.com",
    });
    const options = { ...OPTIONS, fetcher: testVerdict };
    expect(
      (await handleLeadRequest(post(VALID), preview, options)).status
    ).toBe(200);
    expect(sent.map((mail) => mail.to)).toEqual(["qa@example.com"]);
    // Production verifies with its own secret and refuses that answer.
    expect(
      (await handleLeadRequest(post(VALID), production(mailer), options)).status
    ).toBe(403);
    expect(secrets).toEqual([TURNSTILE_TEST_SECRET, "the-secret"]);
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
