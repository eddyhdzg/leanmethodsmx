import { cn } from "cn";
import { Fragment } from "react";

// `bg-border`, not shadcn's `bg-muted`: in this theme that is 1.08:1 on a
// white card and nothing at all on a muted panel. The border color shows on
// both, in both themes.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "bg-border rounded-md motion-safe:animate-pulse",
        className
      )}
      data-slot="skeleton"
      {...props}
    />
  );
}

/** A bar in place of a text. Inline, and sized by the font around it, so its
 * line is already as tall as the text's will be. */
function SkeletonText({
  className,
  ...props
}: React.ComponentProps<typeof Skeleton>) {
  return (
    <Skeleton className={cn("inline-block h-[0.8em]", className)} {...props} />
  );
}

/** The same row of bars, `count` times. */
function SkeletonRows({
  children,
  count,
}: Readonly<{ children: React.ReactNode; count: number }>) {
  return [...Array.from({ length: count }).keys()].map((row) => (
    <Fragment key={row}>{children}</Fragment>
  ));
}

export { Skeleton, SkeletonRows, SkeletonText };
