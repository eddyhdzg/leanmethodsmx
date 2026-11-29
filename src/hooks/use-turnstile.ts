import { useCallback, useRef, useState } from "react";

/** The slice of Cloudflare's widget API this site calls. */
interface TurnstileApi {
  remove: (widgetId: string) => void;
  render: (
    container: HTMLElement,
    options: TurnstileOptions
  ) => string | undefined;
  reset: (widgetId: string) => void;
}

interface TurnstileOptions {
  action: string;
  callback: (token: string) => void;
  "error-callback": () => void;
  "expired-callback": () => void;
  language: string;
  sitekey: string;
  size: "flexible";
  theme: "light" | "dark";
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Loaded from Cloudflare, never self-hosted: a copy breaks on their updates.
const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// "Near the viewport": start a screen ahead, so the check is done by the time
// the visitor reaches the button.
const NEAR = "600px 0px";

let loading: Promise<TurnstileApi> | null = null;

/**
 * Adds Cloudflare's script once per page (or reuses one already there). A
 * failed load is forgotten, so the next mount tries again.
 */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error("Turnstile did not load"));
    };
    script.src = SCRIPT;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : fail();
    script.onerror = fail;
    // appendChild, not append: the Workers types redeclare Element.append.
    document.head.appendChild(script);
  });
  return loading;
}

export interface Turnstile {
  /** Callback ref for the widget's container. */
  container: (node: HTMLDivElement | null) => (() => void) | undefined;
  /** A token is good once: reset after every submit that used one. */
  reset: () => void;
  token: string | null;
}

/**
 * Cloudflare Turnstile, explicitly rendered and lazy: the script loads only
 * when the container comes near the viewport, so a page whose form is never
 * reached never talks to Cloudflare. `siteKey` null (no
 * VITE_TURNSTILE_SITE_KEY) turns it off.
 */
export function useTurnstile(
  siteKey: string | null,
  action: string,
  language: string
): Turnstile {
  const [token, setToken] = useState<string | null>(null);
  const widgetId = useRef<string | null>(null);

  const container = useCallback(
    (node: HTMLDivElement | null) => {
      if (!(node && siteKey)) {
        return;
      }
      let active = true;
      const render = (api: TurnstileApi) => {
        if (!active) {
          return;
        }
        widgetId.current =
          api.render(node, {
            sitekey: siteKey,
            action,
            language,
            size: "flexible",
            // The site's own theme (brief 01's toggle), never the system's.
            theme: document.documentElement.classList.contains("dark")
              ? "dark"
              : "light",
            callback: setToken,
            "expired-callback": () => setToken(null),
            "error-callback": () => setToken(null),
          }) ?? null;
      };
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            loadTurnstile()
              .then(render)
              .catch(() => setToken(null));
          }
        },
        { rootMargin: NEAR }
      );
      observer.observe(node);
      return () => {
        active = false;
        observer.disconnect();
        if (widgetId.current) {
          window.turnstile?.remove(widgetId.current);
          widgetId.current = null;
        }
      };
    },
    [siteKey, action, language]
  );

  const reset = useCallback(() => {
    setToken(null);
    if (widgetId.current) {
      window.turnstile?.reset(widgetId.current);
    }
  }, []);

  return { container, reset, token };
}
