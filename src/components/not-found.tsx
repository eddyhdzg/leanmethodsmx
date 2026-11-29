import { Link } from "@tanstack/react-router";
import { m } from "@/paraglide/messages.js";

export function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-16 md:px-6">
      <h1 className="font-display text-primary text-4xl italic">
        {m.not_found_title()}
      </h1>
      <p className="text-muted-foreground text-lg">{m.not_found_body()}</p>
      <Link
        className="font-ui text-primary inline-flex min-h-11 items-center self-start underline underline-offset-4"
        to="/"
      >
        {m.not_found_home()}
      </Link>
    </div>
  );
}
