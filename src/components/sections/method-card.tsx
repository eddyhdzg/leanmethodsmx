import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import type { FileRouteTypes } from "@/routeTree.gen";

/**
 * A method in a grid, as on the US home: a rounded photo, the method's
 * name, a short line and an italic link with a steel chevron.
 */
export function MethodCard({
  body,
  cta,
  image,
  title,
  to,
}: Readonly<{
  body: string;
  /** The link's label ("Conoce Lean Six Sigma"). */
  cta: string;
  image: { alt: string; source: Picture };
  title: string;
  to: FileRouteTypes["to"];
}>) {
  return (
    <article className="flex flex-col items-center gap-3 text-center">
      <ResponsiveImage
        alt={image.alt}
        className="aspect-video w-full rounded-lg object-cover"
        sizes="(min-width: 768px) 33vw, 100vw"
        source={image.source}
      />
      <h3 className="font-ui text-statement mt-2 text-2xl font-medium text-balance">
        {title}
      </h3>
      <p className="text-muted-foreground max-w-xs">{body}</p>
      <Link
        className="font-display text-ink hover:text-ink-strong focus-visible:ring-ring inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xl italic focus-visible:ring-3 focus-visible:outline-hidden"
        to={to}
      >
        {cta}
        <ChevronRightIcon aria-hidden className="text-brand-steel size-5" />
      </Link>
    </article>
  );
}
