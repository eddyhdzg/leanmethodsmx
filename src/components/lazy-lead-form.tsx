import type { ComponentType } from "react";
import { lazy, Suspense, useCallback } from "react";
import { reloadForStaleChunk } from "@/lib/chunk-reload";
import { m } from "@/paraglide/messages.js";
import type { LeadFormProps } from "./lead-form";

// A screen ahead, as Turnstile's own script (use-turnstile.ts): the form is
// live by the time the visitor reaches it.
const NEAR = "600px 0px";

/** Resolves once any form nears the viewport or is touched; the server never waits. */
let wanted: () => void = () => {
  // Replaced below, in the browser.
};
const nearby =
  typeof window === "undefined"
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        wanted = resolve;
      });

/** The form's code would not load, and a reload will not bring it back. */
function Unavailable() {
  return (
    <p className="text-destructive" role="alert">
      {m.lead_unavailable()}
    </p>
  );
}

// The form's code (Zod's schema, the Turnstile hook, the send) is its own
// chunk, fetched when the form comes near, never with the page. Until then
// the prerendered form shows as it is, its button off until React has it.
const LeadForm = lazy(
  async (): Promise<{ default: ComponentType<LeadFormProps> }> => {
    await nearby;
    try {
      const module = await import("./lead-form");
      return { default: module.LeadForm };
    } catch (error) {
      if (reloadForStaleChunk(error)) {
        return await new Promise<never>(() => {
          // The page is reloading.
        });
      }
      return { default: Unavailable };
    }
  }
);

/**
 * The lead form (brief 04), on the program pages and /contacto, loaded a
 * screen before it scrolls into view or on its first touch.
 */
export function LazyLeadForm(props: LeadFormProps) {
  const watch = useCallback((element: HTMLDivElement | null) => {
    if (!element) {
      return;
    }
    if (!("IntersectionObserver" in window)) {
      wanted();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          wanted();
        }
      },
      { rootMargin: NEAR }
    );
    observer.observe(element);
    element.addEventListener("focusin", wanted);
    element.addEventListener("pointerdown", wanted);
    return () => {
      observer.disconnect();
      element.removeEventListener("focusin", wanted);
      element.removeEventListener("pointerdown", wanted);
    };
  }, []);

  return (
    <div ref={watch}>
      <Suspense fallback={null}>
        <LeadForm {...props} />
      </Suspense>
    </div>
  );
}
