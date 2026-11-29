import { createFileRoute } from "@tanstack/react-router";
import { Hero } from "@/components/layout/hero";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: m.home_title() },
      { name: "description", content: m.home_description() },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <Hero
      actions={
        // It navigates, so it stays an <a>, styled as a button.
        <a
          className={cn(
            buttonVariants({ size: "lg" }),
            // A sentence-long label wraps on a phone instead of overflowing.
            "h-auto min-h-12 max-w-full py-3 text-center whitespace-normal"
          )}
          href="https://leanmethods.com.mx"
        >
          {m.home_current_site()}
        </a>
      }
      title={m.home_tagline()}
    >
      <p>{m.home_description()}</p>
      <p>{m.home_status()}</p>
    </Hero>
  );
}
