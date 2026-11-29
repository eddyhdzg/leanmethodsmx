import { env } from "cloudflare:workers";
import { handleAuthRequest } from "@/server/auth";
import type { ServerEnv } from "@/server/env";
import { parseServerEnv } from "@/server/env";

/** Every address here is a fixture: the real allowlist is a secret. */
export const ADMIN = "admin@example.com";
export const OTHER = "someone@example.com";

/** A host Better Auth allows (AUTH_ALLOWED_HOSTS), over http like dev. */
export const ORIGIN = "http://localhost:4173";

export interface SentMail {
  subject: string;
  text: string;
  to: string;
}

/** The Worker env with the admin secrets set and an EMAIL that records. */
export function authEnv(overrides: Record<string, unknown> = {}) {
  const sent: SentMail[] = [];
  const parsed: ServerEnv = parseServerEnv({
    DEPLOY_ENV: "production",
    DB: env.DB,
    AUTH_RATE_LIMITER: env.AUTH_RATE_LIMITER,
    BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
    ADMIN_EMAILS: ADMIN,
    EMAIL: {
      send: (message: SentMail) => {
        sent.push(message);
        return Promise.resolve({ messageId: `test-${sent.length}` });
      },
    },
    ...overrides,
  });
  return { env: parsed, sent };
}

let ip = 0;

/** A fresh client IP, so each test has its own rate-limit budget. */
export const freshIp = () => {
  ip += 1;
  return `203.0.113.${ip}`;
};

/**
 * Runs the front door and then, as the runtime would, the work it handed to
 * `waitUntil` (an allowlisted address's link is issued after the response).
 */
export async function authRequest(
  serverEnv: ServerEnv,
  request: Request,
  turnstile = false
): Promise<Response> {
  const pending: Promise<unknown>[] = [];
  const response = await handleAuthRequest(request, serverEnv, {
    turnstile,
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  return response;
}

export function requestLink(
  serverEnv: ServerEnv,
  email: string,
  headers: Record<string, string> = {},
  turnstile = false
) {
  return authRequest(
    serverEnv,
    new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": freshIp(),
        ...headers,
      },
      body: JSON.stringify({ email }),
    }),
    turnstile
  );
}

/** The Entrar button's form POST, with the Origin a browser sends. */
export function redeem(
  serverEnv: ServerEnv,
  token: string,
  origin: string = ORIGIN,
  clientIp: string = freshIp()
) {
  const form = new FormData();
  form.append("token", token);
  return authRequest(
    serverEnv,
    new Request(`${ORIGIN}/api/auth/magic-link/verify`, {
      method: "POST",
      headers: { origin, "cf-connecting-ip": clientIp },
      body: form,
    })
  );
}

const TOKEN = /\/admin\/entrar\?token=(?<token>[A-Za-z0-9_-]+)/u;

/** The token in the last magic-link email. */
export function tokenFrom(sent: SentMail[]): string {
  const token = TOKEN.exec(sent.at(-1)?.text ?? "")?.groups?.token;
  if (!token) {
    throw new Error("no magic link was mailed");
  }
  return token;
}

/** The Cookie header a browser would send after this response. */
export function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/** Signs `email` in through the real flow and returns its Cookie header. */
export async function signIn(
  serverEnv: ServerEnv,
  sent: SentMail[],
  email: string
): Promise<string> {
  await requestLink(serverEnv, email);
  return cookieHeader(await redeem(serverEnv, tokenFrom(sent)));
}

/** Headers as a browser on ORIGIN sends them: Better Auth reads the Host. */
export const browserHeaders = (cookie: string) =>
  new Headers({ cookie, host: new URL(ORIGIN).host });

/**
 * `count` calls one after another, as a script hammering a form would, and
 * each answer's status (`null` when the call went on). The local limiter's
 * minutes start on the clock's minute, so a burst that could straddle one
 * waits for the next.
 */
export async function burst(
  count: number,
  send: () => Promise<Response | null>
): Promise<(number | null)[]> {
  const left = 60_000 - (Date.now() % 60_000);
  if (left < 2000) {
    await new Promise((resolve) => setTimeout(resolve, left));
  }
  return await Array.from({ length: count }).reduce<Promise<(number | null)[]>>(
    async (earlier) => [...(await earlier), (await send())?.status ?? null],
    Promise.resolve([])
  );
}
