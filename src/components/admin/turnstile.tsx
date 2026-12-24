import { useEffect, useEffectEvent, useRef } from "react";

/**
 * The Turnstile widget for the magic-link form, loaded only on
 * /admin/entrar. Explicit render, so it mounts into this component and a
 * new `key` gives a fresh token (each one is good for a single request).
 */
const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileOptions {
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
  language: string;
  sitekey: string;
}

interface TurnstileApi {
  remove: (widgetId: string) => void;
  render: (container: HTMLElement, options: TurnstileOptions) => string;
}

function isTurnstile(value: unknown): value is TurnstileApi {
  return (
    typeof value === "object" &&
    value !== null &&
    "render" in value &&
    typeof value.render === "function" &&
    "remove" in value &&
    typeof value.remove === "function"
  );
}

function readTurnstile(): TurnstileApi | null {
  const api: unknown = Reflect.get(window, "turnstile");
  return isTurnstile(api) ? api : null;
}

let loading: Promise<TurnstileApi | null> | null = null;

function loadTurnstile(): Promise<TurnstileApi | null> {
  loading ??= new Promise((resolve) => {
    const ready = readTurnstile();
    if (ready) {
      resolve(ready);
      return;
    }
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.addEventListener("load", () => resolve(readTurnstile()));
    script.addEventListener("error", () => resolve(null));
    // appendChild: the Worker types redefine Element.append (HTMLRewriter).
    document.head.appendChild(script);
  });
  return loading;
}

export function Turnstile({
  siteKey,
  onToken,
}: Readonly<{ siteKey: string; onToken: (token: string | null) => void }>) {
  const container = useRef<HTMLDivElement>(null);
  const report = useEffectEvent(onToken);

  useEffect(() => {
    let widget: string | null = null;
    let cancelled = false;
    loadTurnstile().then((api) => {
      if (cancelled || !(api && container.current)) {
        return;
      }
      widget = api.render(container.current, {
        sitekey: siteKey,
        language: "es",
        callback: (token) => report(token),
        "expired-callback": () => report(null),
        "error-callback": () => report(null),
      });
    });
    return () => {
      cancelled = true;
      if (widget) {
        readTurnstile()?.remove(widget);
      }
    };
  }, [siteKey]);

  // The widget's own height, so the button below it never moves.
  return <div className="h-[65px]" ref={container} />;
}
