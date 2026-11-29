import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** The page column: centered, 72rem at most, 16 px gutters on a phone. */
export function Container({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("mx-auto w-full max-w-6xl px-4 md:px-6", className)}
      {...props}
    />
  );
}

/** A band of the page with the site's vertical rhythm. */
export function Section({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("py-12 md:py-20", className)} {...props} />;
}
