import { Hero } from "@/components/layout/hero";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

/**
 * Stands in for a page brief 02 writes, so every link in the header and the
 * footer lands on a real page. Delete it with the last placeholder route.
 */
export function ComingSoon({ title }: Readonly<{ title: string }>) {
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
      title={title}
    >
      <p>{m.home_status()}</p>
    </Hero>
  );
}
