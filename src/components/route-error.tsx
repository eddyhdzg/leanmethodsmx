import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { m } from "@/paraglide/messages.js";

/** What Chrome, Firefox and Safari say when a dynamic import's file is gone. */
const STALE_CHUNK_RE =
  /^(?:Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed)/u;

/**
 * A route that throws renders this instead of TanStack's English fallback,
 * which also prints the raw error message. Details stay in the Worker logs.
 *
 * A tab older than the last deploy that follows a link asks for a chunk that
 * no longer exists (the page fetch in page-data.ts): it reloads into the
 * current build instead, already at the new URL. No loop: a prerendered page
 * hydrates from its own HTML without that chunk (e2e/layout.spec.ts).
 */
export function RouteError({ error }: ErrorComponentProps) {
  useEffect(() => {
    if (error instanceof Error && STALE_CHUNK_RE.test(error.message)) {
      window.location.reload();
    }
  }, [error]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-16 md:px-6">
      <h1 className="font-display text-primary text-4xl italic">
        {m.error_title()}
      </h1>
      <p className="text-muted-foreground text-lg">{m.error_body()}</p>
      <a className="font-ui text-primary underline underline-offset-4" href="/">
        {m.error_home()}
      </a>
    </div>
  );
}
