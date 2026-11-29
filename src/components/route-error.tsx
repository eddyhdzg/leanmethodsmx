import { m } from "@/paraglide/messages.js";

/**
 * A route that throws renders this instead of TanStack's English fallback,
 * which also prints the raw error message. Details stay in the Worker logs.
 */
export function RouteError() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-display text-primary text-4xl italic">
        {m.error_title()}
      </h1>
      <p className="text-muted-foreground text-lg">{m.error_body()}</p>
      <a className="font-ui text-primary underline underline-offset-4" href="/">
        {m.error_home()}
      </a>
    </main>
  );
}
