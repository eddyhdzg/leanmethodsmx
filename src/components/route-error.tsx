import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { reloadForStaleChunk } from "@/lib/chunk-reload";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";

/**
 * A route that throws renders this instead of TanStack's English fallback,
 * which also prints the raw error message. Details stay in the Worker logs.
 *
 * A tab older than the last deploy that follows a link asks for a chunk that
 * no longer exists (the page fetch in page-data.ts): it reloads into the
 * current build, already at the new URL, once (chunk-reload.ts). A hover
 * preload that fails renders nothing, so it never reloads.
 */
export function RouteError({ error }: ErrorComponentProps) {
  useEffect(() => {
    reloadForStaleChunk(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-16 md:px-6">
      <h1 className="font-display text-primary text-4xl italic">
        {m.error_title()}
      </h1>
      <p className="text-muted-foreground text-lg">{m.error_body()}</p>
      <a
        className="font-ui text-primary underline underline-offset-4"
        href={localizeHref("/")}
      >
        {m.error_home()}
      </a>
    </div>
  );
}
