import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { magicLink } from "better-auth/plugins/magic-link";
import { z } from "zod";
import { roleForEmail } from "@/lib/roles";
import { m } from "@/paraglide/messages.js";
import { baseLocale } from "@/paraglide/runtime.js";
import { getDb } from "./db";
import type { ServerEnv } from "./env";
import type { StrictLimit } from "./rate-limit";
import { limitFirst, limitStrictly } from "./rate-limit";
import { account, session, user, verification } from "./schema";
import { turnstileSecret } from "./turnstile";

/**
 * Better Auth for /admin (brief 05): magic link only, sessions in D1, an
 * email allowlist (src/lib/roles.ts). No passwords, no social sign-in, no
 * sign-up screen: only an allowlisted address is ever sent a link, and its
 * first redeem creates the user.
 */

/**
 * Every host allowed to serve auth. Better Auth builds each link from the
 * request's Host when it matches, so a preview mails links to itself and a
 * forged Host is refused. A `*` crosses dots, still inside our subdomain.
 * At M4 add leanmethods.com.mx (docs/sop/deploy.md#toggles).
 */
export const AUTH_ALLOWED_HOSTS = [
  "leanmethodsmx.eddyhdzg.workers.dev",
  "leanmethodsmx-pr-*.eddyhdzg.workers.dev",
  // `pnpm dev`, and `pnpm preview` (what e2e runs against).
  "localhost:3000",
  "localhost:4173",
];

/** The one sender magic links use (cloudflare.config.ts allows it). */
const MAGIC_LINK_SENDER = "noreply@eddyhdzg.com";

const MAGIC_LINK_TTL_S = 15 * 60;
const SESSION_TTL_S = 30 * 24 * 60 * 60;
const DAY_S = 24 * 60 * 60;

const SIGN_IN_PATH = "/api/auth/sign-in/magic-link";
const VERIFY_PATH = "/api/auth/magic-link/verify";
const ADMIN_PATH = "/admin";
const SIGN_IN_PAGE = "/admin/entrar";

const SITEVERIFY_TIMEOUT_MS = 10_000;

type AuthEnv = Pick<
  ServerEnv,
  "DB" | "ADMIN_EMAILS" | "DEPLOY_ENV" | "EMAIL" | "TURNSTILE_SECRET_KEY"
> & { BETTER_AUTH_SECRET: string };

interface MagicLink {
  email: string;
  token: string;
  url: string;
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** The Spanish email: a link to /admin/entrar, never to Better Auth's GET. */
function magicLinkMail(link: string) {
  const options = { locale: baseLocale };
  const body = m.admin_mail_body({}, options);
  const ignore = m.admin_mail_ignore({}, options);
  const href = escapeHtml(link);
  return {
    subject: m.admin_mail_subject({}, options),
    text: `${body}\n\n${link}\n\n${ignore}\n`,
    html: `<p>${escapeHtml(body)}</p><p><a href="${href}">${escapeHtml(m.admin_mail_button({}, options))}</a></p><p>${escapeHtml(ignore)}</p>`,
  };
}

async function sendMagicLink(env: AuthEnv, { email, token, url }: MagicLink) {
  // The front door already refused everyone else; this is the second guard.
  if (roleForEmail(email, env) !== "admin") {
    return;
  }
  // Scanner-safe: the page's button POSTs the token, a GET never redeems it.
  const link = new URL(SIGN_IN_PAGE, url);
  link.searchParams.set("token", token);
  if (!env.EMAIL) {
    console.warn("magic link not sent: no EMAIL binding (CF_SEND_EMAIL)");
    if (import.meta.env.DEV) {
      console.log(`magic link (dev only): ${link}`);
    }
    return;
  }
  try {
    await env.EMAIL.send({
      from: { name: "Lean Methods México", email: MAGIC_LINK_SENDER },
      to: email,
      ...magicLinkMail(link.toString()),
    });
  } catch (error) {
    // Logged, not thrown: the answer stays the same for every address.
    console.error("magic link mail failed", String(error));
  }
}

/** A Better Auth instance over this env's D1. Built per request: two people
 * sign in here, so the few milliseconds never matter. */
export function createAuth(env: AuthEnv) {
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: { allowedHosts: AUTH_ALLOWED_HOSTS },
    basePath: "/api/auth",
    database: drizzleAdapter(getDb(env.DB), {
      provider: "sqlite",
      schema: { user, session, account, verification },
      // D1 has no interactive transactions (AGENTS.md landmines).
      transaction: false,
    }),
    session: {
      expiresIn: SESSION_TTL_S,
      updateAge: DAY_S,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    // rateLimit guards sign-in and redeem first (the binding, then a D1
    // count), across isolates; Better Auth's own limiter counts per isolate.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // Secure cookies (the `__Secure-` names) on every build but `pnpm
      // dev`'s plain-http localhost. Better Auth would decide from
      // process.env.NODE_ENV, which workerd leaves empty: unset, a deployed
      // Worker got cookies without Secure.
      useSecureCookies: !import.meta.env.DEV,
    },
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_TTL_S,
        // D1 holds a hash: a database read never yields a working link.
        storeToken: "hashed",
        sendMagicLink: (data) => sendMagicLink(env, data),
      }),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;

const SignInSchema = z.object({ email: z.email() });

const SiteverifySchema = z.object({ success: z.boolean() });

const clientIp = (request: Request) => request.headers.get("cf-connecting-ip");

/** Turnstile Siteverify for the `x-turnstile-token` header. A missing token,
 * a missing secret, or a Siteverify that cannot be reached is a no. */
async function passesTurnstile(
  env: AuthEnv,
  request: Request
): Promise<boolean> {
  const token = request.headers.get("x-turnstile-token");
  const secret = turnstileSecret(env);
  if (!(token && secret)) {
    return false;
  }
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  const ip = clientIp(request);
  if (ip) {
    form.append("remoteip", ip);
  }
  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
      }
    );
    if (!res.ok) {
      return false;
    }
    const parsed = SiteverifySchema.safeParse(await res.json());
    return parsed.success && parsed.data.success;
  } catch {
    return false;
  }
}

/** The request's headers for a request Better Auth answers in its place. */
function forwardHeaders(request: Request, contentType: string | null) {
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  if (contentType) {
    headers.set("content-type", contentType);
  } else {
    headers.delete("content-type");
  }
  return headers;
}

async function readEmail(request: Request): Promise<string | null> {
  try {
    const parsed = SignInSchema.safeParse(await request.json());
    return parsed.success ? parsed.data.email : null;
  } catch {
    return null;
  }
}

/** What the route hands the front door besides the request and env. */
interface AuthOptions {
  /** The build has a Turnstile site key, so the widget renders. */
  turnstile: boolean;
  /** Work that runs after the response (`waitUntil` from cloudflare:workers). */
  waitUntil: (promise: Promise<unknown>) => void;
}

/**
 * POST /api/auth/sign-in/magic-link, past the rate limit: Turnstile, then
 * the allowlist, both before Better Auth runs. Every address gets the same
 * answer at the same moment: an allowlisted one has its link written and
 * mailed after the response, so neither the body nor the timing tells
 * whether an address has access. Any other address gets nothing written and
 * nothing sent.
 */
async function requestMagicLink(
  request: Request,
  env: AuthEnv,
  auth: Auth,
  options: AuthOptions
): Promise<Response> {
  if (options.turnstile && !(await passesTurnstile(env, request))) {
    return Response.json({ error: "turnstile" }, { status: 403 });
  }
  const email = await readEmail(request);
  if (!email) {
    return Response.json({ error: "invalid-email" }, { status: 400 });
  }
  if (roleForEmail(email, env) === "admin") {
    const link = auth.handler(
      new Request(request.url, {
        method: "POST",
        headers: forwardHeaders(request, "application/json"),
        body: JSON.stringify({ email }),
      })
    );
    options.waitUntil(
      link
        .then((response) => {
          if (!response.ok) {
            console.error("magic link not issued", response.status);
          }
        })
        .catch((error: unknown) => {
          console.error("magic link not issued", String(error));
        })
    );
  }
  return Response.json({ status: true });
}

async function readToken(request: Request): Promise<string> {
  try {
    const token = (await request.formData()).get("token");
    return typeof token === "string" ? token : "";
  } catch {
    return "";
  }
}

/**
 * POST /api/auth/magic-link/verify, from the "Entrar" button: Better Auth's
 * verify (a GET) runs here and only here. Success sets the session and goes
 * to /admin; a used, expired or unknown token goes back to /admin/entrar with
 * `?error=`.
 */
async function redeemMagicLink(
  request: Request,
  auth: Auth
): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "origin" }, { status: 403 });
  }
  const verify = new URL(VERIFY_PATH, request.url);
  verify.searchParams.set("token", await readToken(request));
  verify.searchParams.set("callbackURL", ADMIN_PATH);
  verify.searchParams.set("errorCallbackURL", SIGN_IN_PAGE);
  return await auth.handler(
    new Request(verify, {
      method: "GET",
      headers: forwardHeaders(request, null),
    })
  );
}

type Route = "sign-in" | "redeem" | "sign-out";

/**
 * Only the endpoints /admin uses, matched exactly. Any other path, a
 * trailing slash or a doubled one included, never reaches Better Auth:
 * its router may still match such a variant, and the guards above would
 * not run.
 */
const ROUTES: ReadonlyMap<string, Route> = new Map<string, Route>([
  [`POST ${SIGN_IN_PATH}`, "sign-in"],
  [`POST ${VERIFY_PATH}`, "redeem"],
  ["POST /api/auth/sign-out", "sign-out"],
]);

/** Sign-in and redeem, each per address: 10 a minute. */
const AUTH_LIMIT: StrictLimit = { limit: 10, windowMs: 60 * 1000 };

/**
 * The rate limit sign-in and redeem meet before anything else: the binding
 * as the cheap first gate (approximate, per Cloudflare location), then the
 * strict D1 count, which decides (src/server/rate-limit.ts). Both key on the
 * path and a hash of the address.
 */
async function rateLimit(
  request: Request,
  env: ServerEnv,
  path: string
): Promise<Response | null> {
  return (
    (await limitFirst(env.AUTH_RATE_LIMITER, request, path, env.DEPLOY_ENV)) ??
    (await limitStrictly(env.DB, request, path, AUTH_LIMIT))
  );
}

/**
 * The front door for /api/auth/*. Sign-in and redeem meet their rate limit
 * first (`rateLimit`), before the secret, Turnstile or any body is read.
 * Sign-out is never limited: it only removes access, and a refused one would
 * look to the page like one that worked. `turnstile` is on when the build
 * has a site key (the widget renders); then a request without a valid token
 * is refused, even if the secret is missing.
 */
export async function handleAuthRequest(
  request: Request,
  env: ServerEnv,
  options: AuthOptions
): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === VERIFY_PATH && request.method !== "POST") {
    // GET never redeems: a mail scanner that opens the link burns nothing.
    return new Response(null, { status: 405, headers: { allow: "POST" } });
  }
  const route = ROUTES.get(`${request.method} ${pathname}`);
  if (!route) {
    return Response.json({ error: "not-found" }, { status: 404 });
  }
  const refused =
    route === "sign-out" ? null : await rateLimit(request, env, pathname);
  if (refused) {
    return refused;
  }
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) {
    return Response.json({ error: "not-configured" }, { status: 503 });
  }
  const authEnv = { ...env, BETTER_AUTH_SECRET: secret };
  const auth = createAuth(authEnv);
  if (route === "sign-in") {
    return await requestMagicLink(request, authEnv, auth, options);
  }
  if (route === "redeem") {
    return await redeemMagicLink(request, auth);
  }
  return await auth.handler(request);
}
