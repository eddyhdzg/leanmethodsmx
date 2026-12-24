import type { FormEvent, ReactNode } from "react";
import {
  useCallback,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { z } from "zod/mini";
// The variants, not Base UI's Button: native buttons keep Base UI out of the
// form's own chunk (lazy-lead-form.tsx).
import { buttonVariants } from "@/components/ui/button-variants";
import { useTurnstile } from "@/hooks/use-turnstile";
import type { LeadField, LeadProgram } from "@/lib/lead-schema";
import {
  HONEYPOT_FIELD,
  LEAD_TURNSTILE_ACTION,
  LeadFormSchema,
  LeadProgramSchema,
  programLabel,
} from "@/lib/lead-schema";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import type { Locale } from "@/paraglide/runtime.js";
import { getLocale } from "@/paraglide/runtime.js";

type FieldErrors = Partial<Record<LeadField, string>>;

/** What the form holds before the schema reads it. */
type FormValues = Record<Exclude<LeadField, "consent">, string> & {
  consent: boolean;
};

type Failure = "fields" | "pending" | "verify" | "rate" | "server";

type Status =
  | { state: "idle" }
  | { state: "sending" }
  | { state: "sent" }
  | { state: "failed"; failure: Failure };

const FAILURE_MESSAGES: Record<Failure, () => string> = {
  fields: m.lead_error_fields,
  pending: m.lead_error_verify_pending,
  verify: m.lead_error_verify,
  rate: m.lead_error_rate,
  server: m.lead_error_server,
};

/** Turnstile is on when the build has a site key (VITE_TURNSTILE_SITE_KEY). */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() || null;

const FIELD_ORDER: LeadField[] = [
  "name",
  "email",
  "phone",
  "company",
  "role",
  "city",
  "program",
  "message",
  "consent",
];

function formValues(form: HTMLFormElement): FormValues {
  const data = new FormData(form);
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    company: text("company"),
    role: text("role"),
    city: text("city"),
    program: text("program"),
    message: text("message"),
    consent: data.get("consent") === "on",
  };
}

/** The first message for each field, in the order the form shows them. */
function fieldErrors(
  error: z.core.$ZodError<z.output<typeof LeadFormSchema>>
): FieldErrors {
  const flat = z.flattenError(error).fieldErrors;
  const errors: FieldErrors = {};
  for (const field of FIELD_ORDER) {
    const first = flat[field]?.[0];
    if (first) {
      errors[field] = first;
    }
  }
  return errors;
}

/** The form field an input event came from, if it is one. */
function fieldOf(target: EventTarget): LeadField | undefined {
  const name =
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement
      ? target.name
      : "";
  return FIELD_ORDER.find((field) => field === name);
}

function withoutError(errors: FieldErrors, field: LeadField): FieldErrors {
  if (!errors[field]) {
    return errors;
  }
  const { [field]: _cleared, ...rest } = errors;
  return rest;
}

/** The server's answer, as the form shows it. */
function failureFor(status: number): Failure {
  if (status === 400) {
    return "fields";
  }
  if (status === 403) {
    return "verify";
  }
  return status === 429 ? "rate" : "server";
}

/** Posts the form; never throws, so the form always learns what happened. */
async function postLead(
  form: HTMLFormElement,
  token: string | null,
  locale: Locale
): Promise<Status> {
  const honeypot = new FormData(form).get(HONEYPOT_FIELD);
  try {
    const response = await fetch("/api/lead", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...formValues(form),
        [HONEYPOT_FIELD]: typeof honeypot === "string" ? honeypot : "",
        page: window.location.pathname,
        locale,
        turnstileToken: token ?? undefined,
      }),
    });
    return response.ok
      ? { state: "sent" }
      : { state: "failed", failure: failureFor(response.status) };
  } catch {
    return { state: "failed", failure: "server" };
  }
}

function focusOnMount(node: HTMLElement | null) {
  node?.focus();
}

const noSubscription = () => () => undefined;
const onClient = () => true;
const onServer = () => false;

/**
 * False in the prerendered HTML, true once React runs. The send button waits
 * for it: a native post before then would show the endpoint's JSON instead of
 * the form's answer.
 */
function useHydrated(): boolean {
  return useSyncExternalStore(noSubscription, onClient, onServer);
}

/** id and ARIA wiring for a field's control. */
function control(prefix: string, name: LeadField, error: string | undefined) {
  const id = `${prefix}-${name}`;
  return {
    id,
    name,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${id}-error` : undefined,
  };
}

// Pill fields, as the US contact form draws them; the message box is a
// rounded rectangle (below).
const CONTROL =
  "h-11 w-full min-w-0 rounded-full border border-input bg-background px-4 text-base text-foreground focus-visible:outline-hidden transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive aria-invalid:ring-destructive/20";

interface FieldProps {
  children: ReactNode;
  error: string | undefined;
  /** The control's id (`control()`). */
  htmlFor: string;
  label: string;
  optional?: boolean;
}

/** A label, its control and the control's error. */
function Field({ children, error, htmlFor, label, optional }: FieldProps) {
  return (
    <div className="grid gap-1.5">
      <label className="font-ui text-sm font-medium" htmlFor={htmlFor}>
        {label}
        {optional ? (
          <span className="text-muted-foreground font-normal">
            {" "}
            {m.lead_optional()}
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p className="text-destructive text-sm" id={`${htmlFor}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface LeadFormProps {
  /** A program page preselects its own program. */
  program?: LeadProgram;
}

/**
 * The contact form (brief 04): checked in the browser with the schema the
 * endpoint uses, sent as JSON to /api/lead, success and errors inline with no
 * reload. The Turnstile widget loads only when the form nears the viewport.
 */
export function LeadForm({ program }: LeadFormProps) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const formRef = useRef<HTMLFormElement>(null);
  const prefix = useId();
  const locale = getLocale();
  const hydrated = useHydrated();
  const { container, ensure, reset, token } = useTurnstile(
    SITE_KEY,
    LEAD_TURNSTILE_ACTION,
    locale
  );
  const sending = status.state === "sending";

  const onSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const parsed = LeadFormSchema.safeParse(formValues(form));
      if (!parsed.success) {
        const next = fieldErrors(parsed.error);
        setErrors(next);
        setStatus({ state: "idle" });
        const first = FIELD_ORDER.find((field) => next[field]);
        form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
        return;
      }
      setErrors({});
      if (SITE_KEY && !token) {
        setStatus({ state: "failed", failure: "pending" });
        // The widget may never have loaded (a dropped request): try again.
        ensure();
        return;
      }
      setStatus({ state: "sending" });
      // A token is good once: whatever the answer, the widget gets a new one.
      postLead(form, token, locale).then(setStatus).finally(reset);
    },
    [token, locale, reset, ensure]
  );

  const onFieldInput = useCallback((event: FormEvent<HTMLFormElement>) => {
    const field = fieldOf(event.target);
    if (field) {
      setErrors((current) => withoutError(current, field));
    }
  }, []);

  const retry = useCallback(() => formRef.current?.requestSubmit(), []);

  if (status.state === "sent") {
    return (
      <p
        className="border-border bg-muted font-ui rounded-lg border p-6 text-lg"
        ref={focusOnMount}
        role="status"
        tabIndex={-1}
      >
        {m.lead_success()}
      </p>
    );
  }

  return (
    <form
      action="/api/lead"
      className="grid gap-5"
      method="post"
      noValidate
      onInput={onFieldInput}
      onSubmit={onSubmit}
      ref={formRef}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          error={errors.name}
          htmlFor={`${prefix}-name`}
          label={m.lead_name()}
        >
          <input
            {...control(prefix, "name", errors.name)}
            autoComplete="name"
            className={CONTROL}
            required
          />
        </Field>
        <Field
          error={errors.email}
          htmlFor={`${prefix}-email`}
          label={m.lead_email()}
        >
          <input
            {...control(prefix, "email", errors.email)}
            autoComplete="email"
            className={CONTROL}
            inputMode="email"
            required
            type="email"
          />
        </Field>
        <Field
          error={errors.phone}
          htmlFor={`${prefix}-phone`}
          label={m.lead_phone()}
          optional
        >
          <input
            {...control(prefix, "phone", errors.phone)}
            autoComplete="tel"
            className={CONTROL}
            type="tel"
          />
        </Field>
        <Field
          error={errors.company}
          htmlFor={`${prefix}-company`}
          label={m.lead_company()}
          optional
        >
          <input
            {...control(prefix, "company", errors.company)}
            autoComplete="organization"
            className={CONTROL}
          />
        </Field>
        <Field
          error={errors.role}
          htmlFor={`${prefix}-role`}
          label={m.lead_role()}
          optional
        >
          <input
            {...control(prefix, "role", errors.role)}
            autoComplete="organization-title"
            className={CONTROL}
          />
        </Field>
        <Field
          error={errors.city}
          htmlFor={`${prefix}-city`}
          label={m.lead_city()}
          optional
        >
          <input
            {...control(prefix, "city", errors.city)}
            autoComplete="address-level2"
            className={CONTROL}
          />
        </Field>
      </div>
      <Field
        error={errors.program}
        htmlFor={`${prefix}-program`}
        label={m.lead_program()}
      >
        <select
          {...control(prefix, "program", errors.program)}
          className={CONTROL}
          defaultValue={program ?? ""}
          required
        >
          <option disabled value="">
            {m.lead_program_placeholder()}
          </option>
          {LeadProgramSchema.options.map((slug) => (
            <option key={slug} value={slug}>
              {programLabel(slug)}
            </option>
          ))}
        </select>
      </Field>
      <Field
        error={errors.message}
        htmlFor={`${prefix}-message`}
        label={m.lead_message()}
        optional
      >
        <textarea
          {...control(prefix, "message", errors.message)}
          className={cn(CONTROL, "h-auto min-h-32 rounded-2xl py-2")}
          rows={5}
        />
      </Field>
      <div className="grid gap-1.5">
        <div className="flex items-start gap-3">
          <input
            {...control(prefix, "consent", errors.consent)}
            className="accent-primary mt-0.5 size-6 shrink-0"
            required
            type="checkbox"
          />
          <label className="text-sm leading-6" htmlFor={`${prefix}-consent`}>
            {m.lead_consent_before()}
            <a
              className="text-primary underline underline-offset-4"
              href="/aviso-de-privacidad"
            >
              {m.lead_consent_link()}
            </a>
            {m.lead_consent_after()}
          </label>
        </div>
        {errors.consent ? (
          <p
            className="text-destructive text-sm"
            id={`${prefix}-consent-error`}
          >
            {errors.consent}
          </p>
        ) : null}
      </div>
      {/* Only bots fill this: off screen, out of the tab order, hidden from
          assistive tech, never autofilled. */}
      <div
        aria-hidden="true"
        className="absolute -left-[9999px] h-px w-px overflow-hidden"
      >
        <label>
          {m.lead_honeypot()}
          <input autoComplete="off" name={HONEYPOT_FIELD} tabIndex={-1} />
        </label>
      </div>
      {SITE_KEY ? (
        // The widget's own height. Not a minimum: the line its frame sits on
        // is 7 px taller, and the button would drop by that once it loads.
        <div className="h-[65px]" data-turnstile ref={container} />
      ) : null}
      {status.state === "failed" ? (
        <div
          className="border-destructive/40 text-destructive flex flex-wrap items-center gap-3 rounded-lg border p-4"
          role="alert"
        >
          <p className="grow">{FAILURE_MESSAGES[status.failure]()}</p>
          {status.failure === "fields" ? null : (
            <button
              // Its own text color, not the alert's: the destructive red on
              // the dark outline fill is 4.29:1, under AA's 4.5:1.
              className={cn(
                buttonVariants({ variant: "outline" }),
                "text-foreground h-11 px-4"
              )}
              onClick={retry}
              type="button"
            >
              {m.lead_retry()}
            </button>
          )}
        </div>
      ) : null}
      <button
        // The brand pill, the form's full width. No opacity fade: it would
        // pass through a low-contrast color when the button comes on at
        // hydration, so cn() drops the variant's own transition.
        className={cn(
          buttonVariants({ variant: "brand" }),
          "w-full transition-colors"
        )}
        disabled={sending || !hydrated}
        type="submit"
      >
        {sending ? m.lead_sending() : m.lead_submit()}
      </button>
      {/* The button stays off without JavaScript: say why. */}
      <noscript>
        <p className="text-muted-foreground">{m.lead_needs_js()}</p>
      </noscript>
    </form>
  );
}
