import { Link } from "@tanstack/react-router";
import { m } from "@/paraglide/messages.js";

export function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-display text-primary text-4xl italic">
        {m.not_found_title()}
      </h1>
      <p className="text-muted-foreground text-lg">{m.not_found_body()}</p>
      <Link
        className="font-ui text-primary underline underline-offset-4"
        to="/"
      >
        {m.not_found_home()}
      </Link>
    </main>
  );
}
