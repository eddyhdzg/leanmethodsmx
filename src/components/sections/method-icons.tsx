import type { Picture } from "vite-imagetools";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { cn } from "@/lib/utils";

/**
 * A method's MX icon (docs/ASSETS.md): one lossless WebP, a disc with a
 * line drawing, the planning method's an arrow on transparency. The discs
 * fill their square, whose corners are opaque white and whose edge blends
 * into it: `disc` clips them to a circle just inside that edge, so no
 * white corner or rim shows on the muted tint or on dark. Decorative:
 * the method's name always sits beside it. A lazy image in a 96 px box, at
 * its own aspect.
 */
export function MethodIcon({
  className,
  icon,
}: Readonly<{
  className?: string;
  icon: { disc: boolean; source: Picture };
}>) {
  return (
    <ResponsiveImage
      alt=""
      className={cn(
        "size-24 shrink-0 object-contain",
        icon.disc && "[clip-path:circle(48%)]",
        className
      )}
      source={icon.source}
    />
  );
}
