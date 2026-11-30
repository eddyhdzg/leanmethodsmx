import type { ReactNode } from "react";
import type { Picture } from "vite-imagetools";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { cn } from "@/lib/utils";

/**
 * A photo beside a section's text, the side alternating down a page as on
 * the US consulting page: the photo on the left, or on the right with
 * `reverse`. On a phone the photo comes first, full width. The h2 leads
 * the markup either way.
 */
export function ImageText({
  children,
  className,
  id,
  image,
  reverse = false,
  statement,
  title,
}: Readonly<{
  children?: ReactNode;
  /** The band's background, such as `bg-muted`. */
  className?: string;
  /** The section's anchor: its Markdown heading's id. */
  id?: string;
  image: { alt: string; source: Picture };
  reverse?: boolean;
  /** 24 px and up: the statement's blue is AA only as large text. */
  statement?: ReactNode;
  title: ReactNode;
}>) {
  return (
    <section className={cn("py-16 md:py-24", className)} id={id}>
      <Container className="grid items-center gap-x-16 gap-y-8 md:grid-cols-2">
        <div className="flex flex-col gap-6">
          {/* No hyphens in a column: "ESTRATÉGICA" fits whole. */}
          <h2 className="font-title-caps text-primary text-balance hyphens-manual">
            {title}
          </h2>
          {statement ? (
            <p className="font-statement text-statement">{statement}</p>
          ) : null}
          {children ? (
            <div className="text-muted-foreground">{children}</div>
          ) : null}
        </div>
        {/* The grid item: ResponsiveImage's <picture> takes no class. Its
            width: half the 1104 px column less the gap, half the viewport
            less the gutters and gap, or the phone's width less its gutters. */}
        <div className={cn("order-first", reverse && "md:order-last")}>
          <ResponsiveImage
            alt={image.alt}
            className="w-full rounded-md"
            sizes="(min-width: 1152px) 520px, (min-width: 768px) calc(50vw - 56px), calc(100vw - 32px)"
            source={image.source}
          />
        </div>
      </Container>
    </section>
  );
}
