// zod/mini, not zod: this ships to the browser with the form, and the full
// build is most of the contact page's JavaScript.
import { z } from "zod/mini";
import { m } from "@/paraglide/messages.js";
import type { Locale } from "@/paraglide/runtime.js";
import { locales } from "@/paraglide/runtime.js";

/**
 * The lead form's fields, shared by the form (field errors before anything
 * is sent) and POST /api/lead (the same rules again, server side). Messages
 * are functions, so each parse speaks the visitor's locale.
 */

/** The programs the form offers. Program pages preselect their own slug. */
export const LeadProgramSchema = z.enum(
  [
    "champion",
    "yellow-belt",
    "green-belt",
    "black-belt",
    "master-black-belt",
    "upgrade-black-belt",
    "consultoria",
    "otro",
  ],
  { error: () => m.lead_error_program() }
);

export type LeadProgram = z.infer<typeof LeadProgramSchema>;

type Message = (
  inputs: Record<string, never>,
  options: { locale?: Locale }
) => string;

// ponytail: the list lives here until brief 02's content/programs.json does;
// then the slugs and names come from there.
const PROGRAM_LABELS: Record<LeadProgram, Message> = {
  champion: m.lead_program_champion,
  "yellow-belt": m.lead_program_yellow_belt,
  "green-belt": m.lead_program_green_belt,
  "black-belt": m.lead_program_black_belt,
  "master-black-belt": m.lead_program_master_black_belt,
  "upgrade-black-belt": m.lead_program_upgrade_black_belt,
  consultoria: m.lead_program_consulting,
  otro: m.lead_program_other,
};

/** A program's name, in the visitor's locale unless one is given. */
export function programLabel(program: LeadProgram, locale?: Locale): string {
  return PROGRAM_LABELS[program]({}, { locale });
}

/**
 * The hidden field only bots fill. The endpoint answers 200 and drops the
 * request, so a bot learns nothing.
 */
export const HONEYPOT_FIELD = "website";

/** Sent with the Turnstile token and checked by siteverify. */
export const LEAD_TURNSTILE_ACTION = "lead";

const SPACES = /\s+/gu;
const LINE_BREAKS = /\r\n?/gu;
const PHONE = /^\+?[\d\s().-]+$/u;
const NON_DIGITS = /\D/gu;
// A site path, never another origin (`//host`, or `/\host`, which URL
// parsing reads as `//host`), a query or a fragment.
const PAGE_PATH = /^\/(?![/\\])[^\s?#\\]*$/u;

/** Collapses every whitespace run, line breaks included, into one space. */
function oneLine(value: string): string {
  return value.replace(SPACES, " ").trim();
}

function tooLong() {
  return m.lead_error_too_long();
}

/** 7 to 15 digits (E.164), with the usual separators. */
function isPhone(value: string): boolean {
  const digits = value.replace(NON_DIGITS, "").length;
  return PHONE.test(value) && digits >= 7 && digits <= 15;
}

/** Empty, or missing, is `null`. */
function optionalText(schema: z.ZodMiniType<string, string>) {
  return z.pipe(
    z.optional(schema),
    z.transform((value: string | undefined) => value || null)
  );
}

/** Optional single-line text. */
function optionalLine(max: number) {
  return optionalText(
    z.string().check(z.overwrite(oneLine), z.maxLength(max, { error: tooLong }))
  );
}

export const LeadFormSchema = z.object({
  name: z
    .string()
    .check(
      z.overwrite(oneLine),
      z.minLength(1, { error: () => m.lead_error_name() }),
      z.maxLength(100, { error: tooLong })
    ),
  email: z.pipe(
    z.string().check(z.trim(), z.maxLength(254, { error: tooLong })),
    z.email({ error: () => m.lead_error_email() })
  ),
  phone: optionalText(
    z.string().check(
      z.overwrite(oneLine),
      z.maxLength(30, { error: tooLong }),
      z.refine((value) => value === "" || isPhone(value), {
        error: () => m.lead_error_phone(),
      })
    )
  ),
  company: optionalLine(120),
  role: optionalLine(120),
  city: optionalLine(120),
  program: LeadProgramSchema,
  message: optionalText(
    z.string().check(
      z.overwrite((value) => value.replace(LINE_BREAKS, "\n").trim()),
      z.maxLength(2000, { error: tooLong })
    )
  ),
  consent: z.literal(true, { error: () => m.lead_error_consent() }),
});

export type LeadField = keyof z.input<typeof LeadFormSchema>;

/** The request body: the form, plus where it was sent from. */
export const LeadRequestSchema = z.extend(LeadFormSchema, {
  page: z.string().check(z.maxLength(300), z.regex(PAGE_PATH)),
  locale: z.enum(locales),
  turnstileToken: z.optional(
    z.string().check(z.minLength(1), z.maxLength(2048))
  ),
});

export type LeadRequest = z.output<typeof LeadRequestSchema>;
