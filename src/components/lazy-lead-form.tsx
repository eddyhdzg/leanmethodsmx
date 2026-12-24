import { createIsomorphicFn } from "@tanstack/react-start";
import type { ComponentType } from "react";
import { lazy, Suspense, useCallback } from "react";
import { Skeleton, SkeletonRows, SkeletonText } from "@/components/ui/skeleton";
import { reloadForStaleChunk } from "@/lib/chunk-reload";
import { m } from "@/paraglide/messages.js";
import type { LeadFormProps } from "./lead-form";
import { LeadForm as LeadFormNow } from "./lead-form";

// A screen ahead, as Turnstile's own script (use-turnstile.ts): the form is
// live by the time the visitor reaches it.
const NEAR = "600px 0px";

/**
 * Resolves once any form nears the viewport: the browser's lazy form waits
 * for it. The server renders the form at once and never reads it.
 */
let wanted: () => void = () => {
  // Replaced below.
};
const nearby = new Promise<void>((resolve) => {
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

// In the browser the form's code (Zod's schema, the Turnstile hook, the
// send) is its own chunk, fetched when the form comes near, never with the
// page. Until then the prerendered form shows as it is, its button off until
// React has it. The server renders it at once: a `lazy` form suspends there
// on the build's first page that has one, and that page's HTML then carries
// the form after the footer, hidden until an inline script moves it. Start's
// compiler keeps one branch per build and drops the other's imports, so the
// chunk stays off every first load (static, it puts the program pages and
// /contacto over JS_GATE).
const leadForm = createIsomorphicFn()
  .server((): ComponentType<LeadFormProps> => LeadFormNow)
  .client(() =>
    lazy(async (): Promise<{ default: ComponentType<LeadFormProps> }> => {
      await nearby;
      try {
        const module = await import("./lead-form");
        return { default: module.LeadForm };
      } catch (error) {
        // A tab older than the last deploy now finds out mid-visit, as the
        // form comes near: the reload costs the scroll position, and any
        // text typed in the moments the fetch took. Unavailable would lose
        // that text too, and leave the visitor no form.
        if (reloadForStaleChunk(error)) {
          return await new Promise<never>(() => {
            // The page is reloading.
          });
        }
        return { default: Unavailable };
      }
    })
  );
const LeadForm = leadForm();

/** A field's label and its control, a pill unless told otherwise. */
function FieldSkeleton({
  control = "h-11 rounded-full",
}: Readonly<{ control?: string }>) {
  return (
    <div className="grid gap-1.5">
      <div className="text-sm">
        <SkeletonText className="w-36" />
      </div>
      <Skeleton className={control} />
    </div>
  );
}

/**
 * The form's own boxes (lead-form.tsx) while its code loads, so what follows
 * it stays put. Only a visit from another page of the site sees it: on a full
 * load the prerendered form is already there.
 */
function LeadFormSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <SkeletonRows count={6}>
          <FieldSkeleton />
        </SkeletonRows>
      </div>
      <FieldSkeleton />
      <FieldSkeleton control="h-34.5 rounded-2xl" />
      <div className="flex items-start gap-3 text-sm leading-6">
        <Skeleton className="mt-0.5 size-6 shrink-0" />
        <div>
          {/* The consent's own words, unseen: they wrap as the form's do. */}
          <Skeleton className="inline">
            <span className="invisible">
              {m.lead_consent_before()}
              {m.lead_consent_link()}
              {m.lead_consent_after()}
            </span>
          </Skeleton>
        </div>
      </div>
      {import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ? (
        <Skeleton className="h-[65px]" />
      ) : null}
      <Skeleton className="h-12 rounded-full" />
    </div>
  );
}

/**
 * The lead form (brief 04), on the program pages and /contacto, loaded a
 * screen before it scrolls into view. Tab and a link to the form scroll it
 * there too. A focus or tap listener would never fire: React stops those
 * events at its root while the form waits to hydrate.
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
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={watch}>
      <Suspense fallback={<LeadFormSkeleton />}>
        <LeadForm {...props} />
      </Suspense>
    </div>
  );
}
