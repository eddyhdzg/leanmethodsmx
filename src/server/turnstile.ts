import { z } from "zod";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Cloudflare's always-pass test secret, a public value. Every PR preview
 * verifies with it (and shows the matching test site key, build-env.ts), so
 * QA can send a lead there; production keeps its real secret.
 */
export const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";

/** The secret this Worker verifies with: the test one on any preview. */
export function turnstileSecret(env: {
  DEPLOY_ENV: string;
  TURNSTILE_SECRET_KEY?: string | undefined;
}): string | null {
  if (env.DEPLOY_ENV === "preview") {
    return TURNSTILE_TEST_SECRET;
  }
  return env.TURNSTILE_SECRET_KEY ?? null;
}

const SiteverifySchema = z.object({
  success: z.boolean(),
  "error-codes": z.array(z.string()).default([]),
  hostname: z.string().optional(),
  action: z.string().optional(),
});

export interface TurnstileCheck {
  /** The widget's action; the token must carry the same one. */
  action: string;
  /** Siteverify's fetch. Tests pass their own. */
  fetcher?: typeof fetch;
  /** The host the form was served from; the token must come from it too. */
  hostname: string;
  remoteIp: string | null;
  secret: string;
  token: string | undefined;
}

export type TurnstileResult =
  | { success: true }
  | { success: false; reason: string };

function fail(reason: string): TurnstileResult {
  return { success: false, reason };
}

/**
 * Checks a widget token with siteverify (a token is good once). Fails closed:
 * a network error, a timeout or an odd answer is a failure. Beyond `success`,
 * the token's action and hostname must match, so a token minted for another
 * form or another site is refused. Cloudflare's always-pass test secret
 * answers `example.com` with no action, so only its own success counts: a
 * preview's lead passes, and a real secret never gets that allowance.
 */
export async function verifyTurnstile(
  check: TurnstileCheck
): Promise<TurnstileResult> {
  if (!check.token) {
    return fail("missing-input-response");
  }
  const body = new URLSearchParams({
    secret: check.secret,
    response: check.token,
  });
  if (check.remoteIp) {
    body.set("remoteip", check.remoteIp);
  }
  try {
    const response = await (check.fetcher ?? fetch)(SITEVERIFY, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return fail(`siteverify-http-${response.status}`);
    }
    const result = SiteverifySchema.safeParse(await response.json());
    if (!result.success) {
      return fail("siteverify-unreadable");
    }
    const verdict = result.data;
    if (!verdict.success) {
      return fail(verdict["error-codes"].join(",") || "rejected");
    }
    if (check.secret === TURNSTILE_TEST_SECRET) {
      return { success: true };
    }
    if (verdict.action !== check.action) {
      return fail("action-mismatch");
    }
    return verdict.hostname === check.hostname
      ? { success: true }
      : fail("hostname-mismatch");
  } catch {
    return fail("siteverify-unreachable");
  }
}
