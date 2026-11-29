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

export function requestLink(
  serverEnv: ServerEnv,
  email: string,
  headers: Record<string, string> = {},
  turnstile = false
) {
  return handleAuthRequest(
    new Request(`${ORIGIN}/api/auth/sign-in/magic-link`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": freshIp(),
        ...headers,
      },
      body: JSON.stringify({ email }),
    }),
    serverEnv,
    { turnstile }
  );
}

export function redeem(serverEnv: ServerEnv, token: string) {
  const form = new FormData();
  form.append("token", token);
  return handleAuthRequest(
    new Request(`${ORIGIN}/api/auth/magic-link/verify`, {
      method: "POST",
      headers: { "cf-connecting-ip": freshIp() },
      body: form,
    }),
    serverEnv,
    { turnstile: false }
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
