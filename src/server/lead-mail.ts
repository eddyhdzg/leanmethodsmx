import { LeadProgramSchema, programLabel } from "@/lib/lead-schema";
import type { ServerEnv } from "./env";
import type { Lead } from "./schema";

export type LeadDelivery =
  | { mode: "email"; to: string; bcc: string | null; mailer: SendEmail }
  | { mode: "log"; reason: string };

type LeadMailEnv = Pick<
  ServerEnv,
  "DEPLOY_ENV" | "EMAIL" | "LEAD_RECIPIENT" | "LEAD_BCC" | "LEAD_TEST_RECIPIENT"
>;

const NO_BINDING = "EMAIL binding is off (CF_SEND_EMAIL)";

/**
 * Who receives a lead's email. Production mails LEAD_RECIPIENT with LEAD_BCC
 * as the backup copy. A preview never mails either: it mails
 * LEAD_TEST_RECIPIENT when that is set and otherwise only logs the lead.
 * Without the EMAIL binding (CF_SEND_EMAIL off) every build only logs.
 *
 * Previews are not even built with the real inboxes (`leadMailVars` in
 * src/lib/build-env.ts); this is the second guard, in case one ever leaks in.
 * The lead endpoint and its retry send through this and nothing else.
 */
export function leadDelivery(env: LeadMailEnv): LeadDelivery {
  if (env.DEPLOY_ENV !== "production") {
    if (!env.LEAD_TEST_RECIPIENT) {
      return { mode: "log", reason: "preview without LEAD_TEST_RECIPIENT" };
    }
    return env.EMAIL
      ? {
          mode: "email",
          to: env.LEAD_TEST_RECIPIENT,
          bcc: null,
          mailer: env.EMAIL,
        }
      : { mode: "log", reason: NO_BINDING };
  }
  if (!env.EMAIL) {
    return { mode: "log", reason: NO_BINDING };
  }
  return env.LEAD_RECIPIENT
    ? {
        mode: "email",
        to: env.LEAD_RECIPIENT,
        bcc: env.LEAD_BCC ?? null,
        mailer: env.EMAIL,
      }
    : { mode: "log", reason: "LEAD_RECIPIENT is not set" };
}

/** The sender Email Sending allows (cloudflare.config.ts). */
const FROM = { email: "leads@eddyhdzg.com", name: "Lean Methods México" };

type Row = [label: string, value: string];
type TextField = "name" | "email" | "phone" | "company" | "role" | "city";

/** The visitor's own fields, in the order the form asks for them. */
const FIELDS: [string, TextField][] = [
  ["Nombre", "name"],
  ["Correo", "email"],
  ["Teléfono", "phone"],
  ["Empresa", "company"],
  ["Puesto", "role"],
  ["Ciudad", "city"],
];

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const HTML_SPECIAL = /[&<>"']/gu;

function escapeHtml(value: string): string {
  return value.replace(HTML_SPECIAL, (char) => HTML_ESCAPES[char] ?? char);
}

/** The program's Spanish name; a slug the form no longer lists stays as is. */
function programName(slug: string): string {
  const program = LeadProgramSchema.safeParse(slug);
  return program.success ? programLabel(program.data, "es") : slug;
}

/** Each field the visitor filled; empty ones are left out, not "n/a". */
function fieldRows(lead: Lead): Row[] {
  const rows: Row[] = [];
  for (const [label, key] of FIELDS) {
    const value = lead[key];
    if (value) {
      rows.push([label, value]);
    }
  }
  rows.push(["Programa", programName(lead.program)]);
  return rows;
}

/** Where the lead came from. */
function contextRows(lead: Lead): Row[] {
  const rows: Row[] = [
    ["Página", lead.page],
    ["Idioma", lead.locale],
  ];
  if (lead.country) {
    rows.push(["País", lead.country]);
  }
  return rows;
}

const INTRO = "Nuevo contacto desde el sitio de Lean Methods México.";
const OUTRO = "Responde a este correo para contestarle directamente.";

function textBody(lead: Lead, fields: Row[], context: Row[]): string {
  const line = ([label, value]: Row) => `${label}: ${value}`;
  return [
    INTRO,
    "",
    ...fields.map(line),
    ...(lead.message ? ["", "Mensaje:", lead.message] : []),
    "",
    ...context.map(line),
    "",
    OUTRO,
  ].join("\n");
}

function htmlBody(lead: Lead, fields: Row[], context: Row[]): string {
  const table = (rows: Row[]) =>
    `<table>${rows
      .map(
        ([label, value]) =>
          `<tr><th align="left" style="padding:4px 12px 4px 0">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`
      )
      .join("")}</table>`;
  const message = lead.message
    ? `<p><strong>Mensaje:</strong></p><p style="white-space:pre-wrap">${escapeHtml(lead.message)}</p>`
    : "";
  return `<p>${INTRO}</p>${table(fields)}${message}${table(context)}<p>${OUTRO}</p>`;
}

export interface LeadMessage {
  html: string;
  subject: string;
  text: string;
}

/**
 * The notification. The subject names the program and the person; the body
 * holds every field the visitor filled and the page it came from, as plain
 * text and a simple HTML copy. Always Spanish, whatever the visitor's
 * language: it goes to the Lean Methods inbox.
 */
export function leadMessage(lead: Lead): LeadMessage {
  const fields = fieldRows(lead);
  const context = contextRows(lead);
  return {
    subject: `Nuevo contacto: ${programName(lead.program)} · ${lead.name}`,
    text: textBody(lead, fields, context),
    html: htmlBody(lead, fields, context),
  };
}

/** "logged": no email was tried (a preview, or no inbox or binding set). */
export type SendOutcome = "sent" | "logged" | "failed";

function errorCode(error: unknown): string | null {
  return error instanceof Error && "code" in error ? String(error.code) : null;
}

const SUMMARY_FIELDS = [
  "name",
  "email",
  "phone",
  "company",
  "role",
  "city",
  "message",
] satisfies (keyof Lead)[];

/**
 * A lead as the logs may show it: its id, how long each field is (0 when
 * empty) and a SHA-256 prefix of the email, to match two log lines. Never a
 * name, address, phone or message: Workers Logs are not where leads live.
 */
export async function leadSummary(lead: Lead) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(lead.email.toLowerCase())
  );
  const emailHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  )
    .join("")
    .slice(0, 16);
  const lengths = Object.fromEntries(
    SUMMARY_FIELDS.map((field) => [field, lead[field]?.length ?? 0])
  );
  return { id: lead.id, lengths, emailHash };
}

/**
 * Sends a lead where `leadDelivery` says, never anywhere else, with Reply-To
 * set to the visitor so answering the email answers them. A lead that is only
 * logged (a preview without a test inbox, or no inbox or binding) logs its
 * summary, never its content.
 */
export async function sendLead(
  env: LeadMailEnv,
  lead: Lead
): Promise<SendOutcome> {
  const delivery = leadDelivery(env);
  if (delivery.mode === "log") {
    console.log(
      JSON.stringify({
        event: "lead.logged",
        reason: delivery.reason,
        lead: await leadSummary(lead),
      })
    );
    return "logged";
  }
  try {
    await delivery.mailer.send({
      from: FROM,
      to: delivery.to,
      ...(delivery.bcc ? { bcc: delivery.bcc } : {}),
      // A bare address: a display name with odd characters must never become
      // a send that fails on every retry.
      replyTo: lead.email,
      ...leadMessage(lead),
    });
    return "sent";
  } catch (error) {
    // The code says what failed; the message could quote an address.
    console.error(
      JSON.stringify({
        event: "lead.mail_failed",
        id: lead.id,
        code: errorCode(error),
        error: error instanceof Error ? error.name : "unknown",
      })
    );
    return "failed";
  }
}
