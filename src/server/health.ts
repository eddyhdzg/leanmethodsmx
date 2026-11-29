import { sql } from "drizzle-orm";
import { getDb } from "./db";
import type { ServerEnv } from "./env";
import { leadDelivery } from "./lead-mail";

export interface Health {
  db: "ok" | "error";
  deployEnv: ServerEnv["DEPLOY_ENV"];
  /** Where a lead's email would go. Never the address itself. */
  leads: "inbox" | "test-inbox" | "log";
  status: "ok" | "degraded";
  version: { id: string | null; tag: string | null };
}

async function pingDb(d1: D1Database): Promise<Health["db"]> {
  try {
    await getDb(d1).get(sql`select 1 as ok`);
    return "ok";
  } catch {
    return "error";
  }
}

function leadRouting(env: ServerEnv): Health["leads"] {
  const delivery = leadDelivery(env);
  if (delivery.mode === "log") {
    return "log";
  }
  return delivery.to === env.LEAD_RECIPIENT ? "inbox" : "test-inbox";
}

/**
 * What the smoke asks a deployed Worker: is D1 bound and answering, which
 * environment is this, where would a lead go, and which version answered. A
 * read, never a write.
 */
export async function checkHealth(env: ServerEnv): Promise<Health> {
  const db = await pingDb(env.DB);
  return {
    status: db === "ok" ? "ok" : "degraded",
    deployEnv: env.DEPLOY_ENV,
    db,
    leads: leadRouting(env),
    version: {
      id: env.CF_VERSION_METADATA?.id || null,
      tag: env.CF_VERSION_METADATA?.tag || null,
    },
  };
}
