import type { ServerEnv } from "./env";

export type LeadDelivery =
  | { mode: "email"; to: string; bcc: string | null }
  | { mode: "log"; reason: string };

type LeadMailEnv = Pick<
  ServerEnv,
  "DEPLOY_ENV" | "LEAD_RECIPIENT" | "LEAD_BCC" | "LEAD_TEST_RECIPIENT"
>;

/**
 * Who receives a lead's email. Production mails LEAD_RECIPIENT with LEAD_BCC
 * as the backup copy. A preview never mails either: it mails
 * LEAD_TEST_RECIPIENT when that is set and otherwise only logs the lead.
 *
 * Previews are not even built with the real inboxes (`leadMailVars` in
 * src/lib/build-env.ts); this is the second guard, in case one ever leaks in.
 * The lead endpoint (brief 04) sends through this and nothing else.
 */
export function leadDelivery(env: LeadMailEnv): LeadDelivery {
  if (env.DEPLOY_ENV !== "production") {
    return env.LEAD_TEST_RECIPIENT
      ? { mode: "email", to: env.LEAD_TEST_RECIPIENT, bcc: null }
      : { mode: "log", reason: "preview without LEAD_TEST_RECIPIENT" };
  }
  return env.LEAD_RECIPIENT
    ? { mode: "email", to: env.LEAD_RECIPIENT, bcc: env.LEAD_BCC ?? null }
    : { mode: "log", reason: "LEAD_RECIPIENT is not set" };
}
