import type { FormEvent } from "react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { m } from "@/paraglide/messages.js";
import { Turnstile } from "./turnstile";

/** The public Turnstile site key; unset (local, CI) means no widget. */
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || null;

type Status =
  "idle" | "sending" | "sent" | "rate-limited" | "turnstile" | "failed";

// The answer for every address is the same 200, allowlisted or not.
const STATUS_BY_CODE: Record<number, Status> = {
  200: "sent",
  403: "turnstile",
  429: "rate-limited",
};

const MESSAGE: Record<Exclude<Status, "idle" | "sending">, () => string> = {
  sent: m.admin_signin_sent,
  "rate-limited": m.admin_signin_rate_limited,
  turnstile: m.admin_signin_turnstile_failed,
  failed: m.admin_signin_failed,
};

/** /admin/entrar: ask for a link, or, with `?token=`, redeem one. */
export function AdminSignIn({
  token,
  failed,
}: Readonly<{ token: string | null; failed: boolean }>) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-display text-primary text-3xl italic">
        {m.admin_signin_title()}
      </h1>
      {token ? <RedeemForm token={token} /> : <RequestForm failed={failed} />}
    </main>
  );
}

/** A plain form POST: opening the link (a GET) never signs in or spends the
 * token, so a mail scanner cannot burn it. Works without JavaScript. */
function RedeemForm({ token }: Readonly<{ token: string }>) {
  return (
    <form
      action="/api/auth/magic-link/verify"
      className="flex flex-col gap-4"
      method="post"
    >
      <p className="text-muted-foreground">{m.admin_redeem_body()}</p>
      <input name="token" type="hidden" value={token} />
      <Button className="min-h-11" size="lg" type="submit">
        {m.admin_redeem_submit()}
      </Button>
    </form>
  );
}

function RequestForm({ failed }: Readonly<{ failed: boolean }>) {
  const [status, setStatus] = useState<Status>("idle");
  const [captcha, setCaptcha] = useState<string | null>(null);
  // A new key renders a new widget, and a new token, after each attempt.
  const [attempt, setAttempt] = useState(0);
  const busy = useRef<boolean>(false);

  const onSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (busy.current) {
        return;
      }
      busy.current = true;
      const email = new FormData(event.currentTarget).get("email");
      setStatus("sending");
      try {
        const response = await fetch("/api/auth/sign-in/magic-link", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(captcha ? { "x-turnstile-token": captcha } : {}),
          },
          body: JSON.stringify({ email }),
        });
        setStatus(STATUS_BY_CODE[response.status] ?? "failed");
      } catch {
        setStatus("failed");
      }
      busy.current = false;
      setCaptcha(null);
      setAttempt((count) => count + 1);
    },
    [captcha]
  );

  const waiting = status === "sending" || Boolean(SITE_KEY && !captcha);
  const notice = status === "idle" || status === "sending" ? null : status;

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit}>
      {failed ? (
        <p className="text-destructive" role="alert">
          {m.admin_link_invalid()}
        </p>
      ) : null}
      <p className="text-muted-foreground">{m.admin_signin_body()}</p>
      <label className="font-ui text-sm font-medium" htmlFor="email">
        {m.admin_signin_email()}
      </label>
      <input
        autoComplete="email"
        className="border-input bg-background focus-visible:outline-ring min-h-11 rounded-lg border px-3 text-base focus-visible:outline-2"
        id="email"
        inputMode="email"
        name="email"
        required
        type="email"
      />
      {SITE_KEY ? (
        <Turnstile key={attempt} onToken={setCaptcha} siteKey={SITE_KEY} />
      ) : null}
      <Button className="min-h-11" disabled={waiting} size="lg" type="submit">
        {status === "sending"
          ? m.admin_signin_sending()
          : m.admin_signin_submit()}
      </Button>
      {/* Two lines, as the usual answer takes: the form is centered on the
          screen, so a taller answer would move all of it. */}
      <p aria-live="polite" className="min-h-10 text-sm" role="status">
        {notice ? MESSAGE[notice]() : null}
      </p>
    </form>
  );
}
