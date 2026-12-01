import type { ComponentProps, ReactNode } from "react";
import type { Picture } from "vite-imagetools";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { cn } from "@/lib/utils";

const VARIANTS = {
  white: "bg-background",
  // The pale steel tint.
  muted: "bg-muted",
  // Navy with white text; on dark, a card with a steel top edge.
  navy: "bg-band text-band-foreground dark:border-t-2 dark:border-brand-steel",
  // On dark, a shadow on the text too, over the scrim behind it.
  photo:
    "text-band-foreground dark:text-on-photo dark:text-shadow-lg dark:text-shadow-overlay",
};

/** On a light band the title is navy; on navy or a photo it takes the text. */
const TITLE = {
  white: "text-primary",
  muted: "text-primary",
  navy: "",
  photo: "",
};

type BandProps = Omit<ComponentProps<"section">, "title"> & {
  /** The band's h2, in light caps. */
  title?: ReactNode;
} & (
    | { variant?: "white" | "muted" | "navy"; image?: never; overlay?: never }
    | {
        variant: "photo";
        /** Decorative (`alt=""`): the band's text carries the meaning. */
        image: Picture;
        /**
         * The veil under the band's text: navy at 60%, which keeps even
         * small white text at 4.55:1 over pure white, just past AA. On
         * dark, no veil: each piece of text has the scrim behind it
         * (`scrim-text`, app.css), reaching 0.75rem above and below, half
         * the gap between two pieces, so their boxes meet rather than
         * stack. The photo's corners stay clear, and from 768 px each
         * scrim's box stays 2rem or more inside the photo's sides; a piece
         * set at the column's start edge takes `scrim-start`. Off for a
         * band with no text on it.
         */
        overlay?: boolean;
      }
  );

/**
 * A full-width section of a page, its content centered: white, the muted
 * tint, navy, or a photo behind a veil.
 */
export function Band({
  children,
  className,
  image,
  overlay = true,
  title,
  variant = "white",
  ...props
}: Readonly<BandProps>) {
  return (
    <section
      className={cn(
        "relative isolate overflow-hidden py-24 md:py-32",
        // The scrim measures the photo by its width (`100cqw`, app.css).
        image && overlay && "@container",
        VARIANTS[variant],
        className
      )}
      {...props}
    >
      {image ? (
        <>
          <ResponsiveImage
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover dark:brightness-[1.08]"
            sizes="100vw"
            source={image}
          />
          <div
            aria-hidden="true"
            className={cn(
              "absolute inset-0 -z-10",
              overlay && "bg-overlay/60 dark:bg-transparent"
            )}
          />
        </>
      ) : null}
      <Container
        className={cn(
          "flex flex-col items-center gap-6 text-center",
          image && overlay && "dark:*:scrim-text [--scrim-block:-0.75rem]"
        )}
      >
        {title ? (
          <h2 className={cn("font-title-caps text-balance", TITLE[variant])}>
            {title}
          </h2>
        ) : null}
        {children}
      </Container>
    </section>
  );
}
