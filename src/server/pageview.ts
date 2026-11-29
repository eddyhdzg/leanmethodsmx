import { z } from "zod";
import {
  COOKIE_MAX_AGE,
  isBot,
  OWNER_COOKIE,
  pageviewLocale,
  pageviewPath,
  readCookie,
  referrerHost,
  VISITOR_COOKIE,
  visitorId,
} from "@/lib/pageview-gate";
import { getDb } from "./db";
import type { ServerEnv } from "./env";
import { pageviews } from "./schema";

type PageviewEnv = Pick<ServerEnv, "DEPLOY_ENV" | "DB">;

/** The beacon's body (src/hooks/use-pageview-beacon.ts). */
const BeaconSchema = z.object({
  path: z.string(),
  referrer: z.string().optional(),
});

const CfSchema = z.object({ country: z.string().length(2) });

/** The first 16 bytes of the SHA-256, as hex: the only form a visitor id is
 * ever stored in. */
async function hashVisitor(id: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(id)
  );
  return [...new Uint8Array(digest).slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function country(request: Request): string | null {
  const parsed = CfSchema.safeParse(Reflect.get(request, "cf"));
  return parsed.success ? parsed.data.country : null;
}

async function readBeacon(request: Request) {
  try {
    return BeaconSchema.safeParse(JSON.parse(await request.text()));
  } catch {
    return null;
  }
}

/**
 * POST /api/pv: one first-party page view. Cloudflare's numbers count every
 * visit but cannot tell the owners' own testing apart; this row can.
 *
 * Production only: previews and local dev are testing by definition, and
 * previews share production's D1. Bots and /admin are dropped. Always 204,
 * so a failing write is invisible to the page, and the write runs after the
 * response (`waitUntil`).
 */
export async function handlePageview(
  request: Request,
  env: PageviewEnv | null,
  waitUntil: (promise: Promise<unknown>) => void
): Promise<Response> {
  const cookies = request.headers.get("cookie");
  const existing = visitorId(cookies);
  const id = existing ?? crypto.randomUUID();
  const headers = new Headers({ "cache-control": "no-store" });
  if (!existing) {
    headers.append(
      "set-cookie",
      `${VISITOR_COOKIE}=${id}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`
    );
  }
  const done = new Response(null, { status: 204, headers });

  if (env?.DEPLOY_ENV !== "production") {
    return done;
  }
  if (isBot(request.headers.get("user-agent"))) {
    return done;
  }
  const beacon = await readBeacon(request);
  const path = beacon?.success ? pageviewPath(beacon.data.path) : null;
  if (!(beacon?.success && path)) {
    return done;
  }
  const row = {
    path,
    locale: pageviewLocale(path),
    referrer: referrerHost(beacon.data.referrer, new URL(request.url).hostname),
    country: country(request),
    visitor: await hashVisitor(id),
    isOwner: readCookie(cookies, OWNER_COOKIE) === "1",
  };
  waitUntil(
    getDb(env.DB)
      .insert(pageviews)
      .values(row)
      .catch((error: unknown) => {
        // Best effort: a lost view is never worth a failed page.
        console.error("pageview write failed", String(error));
      })
  );
  return done;
}
