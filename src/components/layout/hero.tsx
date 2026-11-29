import type { ReactNode } from "react";
import type { Picture } from "vite-imagetools";
import { cn } from "@/lib/utils";
import { Container, Section } from "./container";
import { ResponsiveImage } from "./responsive-image";

/**
 * The top of a page: its h1, a lead, the calls to action and, optionally, the
 * LCP image, which loads eagerly with fetchpriority="high".
 */
export function Hero({
  actions,
  children,
  className,
  eyebrow,
  image,
  title,
}: Readonly<{
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** A short label above the title. */
  eyebrow?: ReactNode;
  image?: { alt: string; source: Picture };
  title: ReactNode;
}>) {
  return (
    <Section className={className}>
      <Container
        className={cn("grid gap-10", image && "md:grid-cols-2 md:items-center")}
      >
        <div className="flex max-w-2xl flex-col gap-6">
          {eyebrow ? (
            <p className="font-ui text-primary text-sm font-semibold tracking-wide uppercase">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-display text-primary text-4xl leading-tight text-balance italic sm:text-5xl">
            {title}
          </h1>
          {children ? (
            <div className="text-muted-foreground flex flex-col gap-4 text-lg">
              {children}
            </div>
          ) : null}
          {actions ? (
            <div className="flex flex-wrap gap-3">{actions}</div>
          ) : null}
        </div>
        {image ? (
          <ResponsiveImage
            alt={image.alt}
            className="h-auto w-full rounded-xl"
            priority
            sizes="(min-width: 768px) 50vw, 100vw"
            source={image.source}
          />
        ) : null}
      </Container>
    </Section>
  );
}
