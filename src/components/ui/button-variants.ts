import { cva } from "class-variance-authority";
import { cn } from "cn";

// Its own module, apart from Button (button.tsx): the shell styles links and
// native buttons with it on every page, and importing it from button.tsx
// brought Base UI's Button into every page's first chunk. Focus: the ring at
// full strength (at 50% it is under 3:1 on white), set off from the button
// by the page's background, so it shows beside a navy or steel pill too,
// and a transparent outline that forced-colors mode draws.
const variants = cva(
  "group/button font-ui focus-visible:border-ring focus-visible:ring-ring focus-visible:ring-offset-background aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all select-none focus-visible:ring-3 focus-visible:ring-offset-2 focus-visible:outline-hidden active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-3 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        secondary:
          "bg-secondary text-secondary-foreground aria-expanded:bg-secondary aria-expanded:text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/15 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
        // The US site's call to action: a navy pill, its label in the
        // accent italic, then a ChevronRight the caller adds.
        brand:
          "font-display bg-primary text-primary-foreground hover:bg-primary/90 rounded-full font-normal italic",
        "outline-brand":
          "font-display border-primary text-primary hover:bg-primary hover:text-primary-foreground rounded-full bg-transparent font-normal italic",
      },
      size: {
        default:
          "h-11 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-11 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 md:h-6 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-11 gap-1 rounded-[min(var(--radius-md),12px)] px-3 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 md:h-8 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-6 text-base has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        icon: "size-11 [&_svg:not([class*='size-'])]:size-5",
        "icon-xs":
          "size-11 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg md:size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-11 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg md:size-8",
        "icon-lg": "size-12 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    // A brand pill's own size, after the size variant so it wins.
    compoundVariants: [
      {
        variant: ["brand", "outline-brand"],
        size: "default",
        class: "h-12 px-6 text-lg [&_svg:not([class*='size-'])]:size-5",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

/**
 * cva's classes, merged by cn: a variant's or a caller's class replaces the
 * base class it conflicts with (`rounded-full` over `rounded-lg`) instead of
 * leaving the winner to Tailwind's stylesheet order.
 */
export function buttonVariants(props?: Parameters<typeof variants>[0]) {
  return cn(variants(props));
}
