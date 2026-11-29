import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ADMIN,
  authEnv,
  authRequest,
  browserHeaders,
  cookieHeader,
  freshIp,
  ORIGIN,
  OTHER,
  redeem,
  requestLink,
  tokenFrom,
} from "../../test/auth-helpers";
import { adminAccess } from "./admin/require-admin";
import { AUTH_ALLOWED_HOSTS, handleAuthRequest } from "./auth";

const SUBJECT = "Tu enlace para entrar a Lean Methods admin";

async function verificationRows(): Promise<number> {
  const { results } = await env.DB.prepare(
    "SELECT count(*) AS n FROM verification"
  ).all<{ n: number }>();
  return results[0]?.n ?? 0;
}

/** IPs freshIp() never hands out, so no other request shares their count
 * (the local limiter and D1 last for the whole file). */
const BURST_IP = {
  signIn: "198.51.100.1",
  redeem: "198.51.100.2",
  strict: "198.51.100.3",
};

/** A binding that never refuses: only the strict D1 count can. */
const LETS_ALL_THROUGH = { limit: () => Promise.resolve({ success: true }) };

/**
 * `count` requests one after another, as a script hammering the form would,
 * and their statuses. The local limiter's minutes start on the clock's
 * minute, so a burst that could straddle one waits for the next.
 */
async function burst(
  count: number,
  send: () => Promise<Response>
): Promise<number[]> {
  const left = 60_000 - (Date.now() % 60_000);
  if (left < 2000) {
    await new Promise((resolve) => setTimeout(resolve, left));
  }
  return await Array.from({ length: count }).reduce<Promise<number[]>>(
    async (earlier) => [...(await earlier), (await send()).status],
    Promise.resolve([])
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("asking for a magic link", () => {
  it("mails an allowlisted address a Spanish link to /admin/entrar", async () => {
    const { env: serverEnv, sent } = authEnv();
    const before = await verificationRows();
    const response = await requestLink(serverEnv, ADMIN);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(ADMIN);
    expect(sent[0]?.subject).toBe(SUBJECT);
    expect(sent[0]?.text).toContain(`${ORIGIN}/admin/entrar?token=`);
    // The link never points at Better Auth's GET verify.
    expect(sent[0]?.text).not.toContain("/api/auth/magic-link/verify");
    expect(await verificationRows()).toBe(before + 1);
  });

  it("stores only a hash of the token", async () => {
    const { env: serverEnv, sent } = authEnv();
    await requestLink(serverEnv, ADMIN);
    const token = tokenFrom(sent);
    const { results } = await env.DB.prepare(
      "SELECT identifier FROM verification"
    ).all<{ identifier: string }>();
    expect(results.some((row) => row.identifier.includes(token))).toBe(false);
  });

  it("answers before an allowlisted link is written or mailed", async () => {
    const { env: serverEnv, sent } = authEnv();
    const pending: Promise<unknown>[] = [];
    const response = await handleAuthRequest(
      new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "cf-connecting-ip": freshIp(),
        },
        body: JSON.stringify({ email: ADMIN }),
      }),
      serverEnv,
      { turnstile: false, waitUntil: (promise) => pending.push(promise) }
    );
    expect(await response.json()).toEqual({ status: true });
    // Same answer, same moment as any other address: the work comes after.
    expect(sent).toHaveLength(0);
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(sent).toHaveLength(1);
  });

  it("answers any other address the same way, writing and sending nothing", async () => {
    const { env: serverEnv, sent } = authEnv();
    const before = await verificationRows();
    const response = await requestLink(serverEnv, OTHER);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: true });
    expect(sent).toHaveLength(0);
    expect(await verificationRows()).toBe(before);
  });

  it("refuses a malformed body", async () => {
    const { env: serverEnv } = authEnv();
    const response = await requestLink(serverEnv, "not-an-email");
    expect(response.status).toBe(400);
  });

  it("refuses a missing or failed Turnstile token with 403 and sends nothing", async () => {
    const { env: serverEnv, sent } = authEnv({
      TURNSTILE_SECRET_KEY: "turnstile-secret",
    });
    const siteverify = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ success: false }));
    const missing = await requestLink(serverEnv, ADMIN, {}, true);
    expect(missing.status).toBe(403);
    expect(siteverify).not.toHaveBeenCalled();
    const failed = await requestLink(
      serverEnv,
      ADMIN,
      { "x-turnstile-token": "bad" },
      true
    );
    expect(failed.status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it("sends once Turnstile says yes", async () => {
    const { env: serverEnv, sent } = authEnv({
      TURNSTILE_SECRET_KEY: "turnstile-secret",
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ success: true })
    );
    const response = await requestLink(
      serverEnv,
      ADMIN,
      { "x-turnstile-token": "good" },
      true
    );
    expect(response.status).toBe(200);
    expect(sent).toHaveLength(1);
  });

  it("fails closed when the widget is on but the secret is missing", async () => {
    const { env: serverEnv, sent } = authEnv();
    const response = await requestLink(
      serverEnv,
      ADMIN,
      { "x-turnstile-token": "any" },
      true
    );
    expect(response.status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  // The local binding counts exactly and refuses the 11th itself. With one
  // that lets everything through, as production's did, the D1 count must.
  it.each([
    { gate: "the binding", ip: BURST_IP.signIn, limiter: {} },
    {
      gate: "the D1 count",
      ip: BURST_IP.strict,
      limiter: { AUTH_RATE_LIMITER: LETS_ALL_THROUGH },
    },
  ])(
    "answers an over-limit sign-in 429 from $gate despite an invalid Turnstile token, never asking Turnstile",
    async ({ ip, limiter }) => {
      const { env: serverEnv, sent } = authEnv({
        TURNSTILE_SECRET_KEY: "turnstile-secret",
        ...limiter,
      });
      const siteverify = vi
        .spyOn(globalThis, "fetch")
        .mockImplementation(() =>
          Promise.resolve(Response.json({ success: false }))
        );
      const attempt = () =>
        requestLink(
          serverEnv,
          ADMIN,
          { "cf-connecting-ip": ip, "x-turnstile-token": "invalid" },
          true
        );
      // 10 a minute get through the limit; Turnstile refuses each.
      const statuses = await burst(10, attempt);
      expect(statuses).toEqual(Array.from({ length: 10 }, () => 403));
      expect(siteverify).toHaveBeenCalledTimes(10);
      siteverify.mockClear();
      expect((await attempt()).status).toBe(429);
      expect(siteverify).not.toHaveBeenCalled();
      expect(sent).toHaveLength(0);
    }
  );

  it("is not configured without BETTER_AUTH_SECRET", async () => {
    const { env: serverEnv } = authEnv({ BETTER_AUTH_SECRET: undefined });
    const response = await requestLink(serverEnv, ADMIN);
    expect(response.status).toBe(503);
  });
});

describe("redeeming a magic link", () => {
  it("never signs in or spends the token on a GET", async () => {
    const { env: serverEnv, sent } = authEnv();
    await requestLink(serverEnv, ADMIN);
    const token = tokenFrom(sent);
    const scanner = await authRequest(
      serverEnv,
      new Request(`${ORIGIN}/api/auth/magic-link/verify?token=${token}`)
    );
    expect(scanner.status).toBe(405);
    expect(scanner.headers.getSetCookie()).toEqual([]);
    // The button still works afterwards.
    const button = await redeem(serverEnv, token);
    expect(button.headers.get("location")).toBe(`${ORIGIN}/admin`);
  });

  it("signs in on the POST, once", async () => {
    const { env: serverEnv, sent } = authEnv();
    await requestLink(serverEnv, ADMIN);
    const token = tokenFrom(sent);

    const first = await redeem(serverEnv, token);
    expect(first.status).toBe(302);
    expect(first.headers.get("location")).toBe(`${ORIGIN}/admin`);
    const cookies = cookieHeader(first);
    expect(cookies).toContain("better-auth.session_token=");
    const access = await adminAccess(browserHeaders(cookies), serverEnv);
    expect(access).toBe("admin");

    const again = await redeem(serverEnv, token);
    expect(again.status).toBe(302);
    expect(again.headers.get("location")).toBe(
      `${ORIGIN}/admin/entrar?error=INVALID_TOKEN`
    );
    expect(again.headers.getSetCookie()).toEqual([]);
  });

  it("refuses a link past its 15 minutes", async () => {
    const { env: serverEnv, sent } = authEnv();
    await requestLink(serverEnv, ADMIN);
    const token = tokenFrom(sent);
    // Age every pending link past its expiry.
    await env.DB.prepare("UPDATE verification SET expires_at = ?")
      .bind(Date.now() - 1000)
      .run();
    const response = await redeem(serverEnv, token);
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/admin/entrar?error=INVALID_TOKEN`
    );
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("answers the 11th redeem in a minute with 429, on a budget of its own", async () => {
    const { env: serverEnv } = authEnv();
    const statuses = await burst(11, () =>
      redeem(serverEnv, "not-a-real-token", ORIGIN, BURST_IP.redeem)
    );
    expect(statuses).toEqual([...Array.from({ length: 10 }, () => 302), 429]);
    // The key is IP and route: the same IP may still ask for a link.
    const link = await requestLink(serverEnv, OTHER, {
      "cf-connecting-ip": BURST_IP.redeem,
    });
    expect(link.status).toBe(200);
  });

  it("refuses an unknown token", async () => {
    const { env: serverEnv } = authEnv();
    const response = await redeem(serverEnv, "not-a-real-token");
    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/admin/entrar?error=INVALID_TOKEN`
    );
  });

  it("refuses a redeem posted from another site, or with Origin: null", async () => {
    const { env: serverEnv } = authEnv();
    const evil = await redeem(serverEnv, "whatever", "https://evil.example");
    expect(evil.status).toBe(403);
    // What a browser sends under `no-referrer`: why /admin/entrar's
    // referrer policy is same-origin (e2e checks the real header).
    const opaque = await redeem(serverEnv, "whatever", "null");
    expect(opaque.status).toBe(403);
  });
});

describe("AUTH_ALLOWED_HOSTS", () => {
  // Better Auth's `*` crosses dots; mirror it to check what must NOT match.
  const matches = (host: string) =>
    AUTH_ALLOWED_HOSTS.some((pattern) =>
      new RegExp(
        `^${pattern
          .split("*")
          .map((part) => part.replace(/[.+?^${}()|[\]\\]/gu, "\\$&"))
          .join(".*")}$`,
        "u"
      ).test(host)
    );

  it("serves production, every PR preview and local", () => {
    for (const host of [
      "leanmethodsmx.eddyhdzg.workers.dev",
      "leanmethodsmx-pr-12.eddyhdzg.workers.dev",
      "localhost:3000",
      "localhost:4173",
    ]) {
      expect(matches(host), host).toBe(true);
    }
  });

  it("refuses other workers and lookalikes", () => {
    for (const host of [
      "eddyhdzg.workers.dev",
      "evil.workers.dev",
      "leanmethodsmx.eddyhdzg.workers.dev.evil.test",
      "leanmethodsmx-pr-1.evil.workers.dev",
    ]) {
      expect(matches(host), host).toBe(false);
    }
  });

  it("lists bare hosts: Better Auth adds the scheme", () => {
    for (const host of AUTH_ALLOWED_HOSTS) {
      expect(host.includes("://"), host).toBe(false);
    }
  });
});

describe("the front door", () => {
  it("lets no other path reach Better Auth, variants included", async () => {
    const { env: serverEnv, sent } = authEnv();
    const before = await verificationRows();
    const paths = [
      "/api/auth/sign-in/magic-link/",
      "/api/auth//sign-in/magic-link",
      "/api/auth/sign-in/email",
      "/api/auth/sign-up/email",
      "/api/auth/get-session",
    ];
    const statuses = await Promise.all(
      paths.map(async (path) => {
        const response = await authRequest(
          serverEnv,
          new Request(`${ORIGIN}${path}`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "cf-connecting-ip": freshIp(),
            },
            body: JSON.stringify({ email: ADMIN, password: "x".repeat(12) }),
          }),
          true
        );
        return response.status;
      })
    );
    expect(statuses).toEqual(paths.map(() => 404));
    expect(sent).toHaveLength(0);
    expect(await verificationRows()).toBe(before);
  });

  it("fails closed on production without a limiter; a preview goes on", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const production = authEnv({ AUTH_RATE_LIMITER: undefined });
    const preview = authEnv({
      DEPLOY_ENV: "preview",
      AUTH_RATE_LIMITER: undefined,
    });
    expect((await requestLink(production.env, OTHER)).status).toBe(503);
    expect((await redeem(production.env, "any")).status).toBe(503);
    expect((await requestLink(preview.env, OTHER)).status).toBe(200);
  });

  it("signs out, and the session is gone from D1", async () => {
    const { env: serverEnv, sent } = authEnv();
    await requestLink(serverEnv, ADMIN);
    const cookies = cookieHeader(await redeem(serverEnv, tokenFrom(sent)));
    const sessions = async () => {
      const { results } = await env.DB.prepare(
        "SELECT count(*) AS n FROM session"
      ).all<{ n: number }>();
      return results[0]?.n ?? 0;
    };
    const before = await sessions();
    // Never limited: even a limiter that refuses everything lets it out.
    const refusing = authEnv({
      AUTH_RATE_LIMITER: { limit: () => Promise.resolve({ success: false }) },
    }).env;
    const response = await authRequest(
      refusing,
      new Request(`${ORIGIN}/api/auth/sign-out`, {
        method: "POST",
        headers: {
          cookie: cookies,
          origin: ORIGIN,
          "content-type": "application/json",
        },
        body: "{}",
      })
    );
    expect(response.status).toBe(200);
    expect(await sessions()).toBe(before - 1);
    // The browser is told to drop the cookies.
    expect(cookieHeader(response)).toContain("session_token=");
    expect(
      response.headers.getSetCookie().every((c) => c.includes("Max-Age=0"))
    ).toBe(true);
  });
});
