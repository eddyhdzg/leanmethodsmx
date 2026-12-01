import type { Picture } from "vite-imagetools";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { cn } from "@/lib/utils";

/**
 * A method's MX icon (docs/ASSETS.md): one lossless WebP, a disc with a
 * line drawing, the planning method's an arrow on transparency. The discs
 * fill their square, whose corners are opaque white: `disc` rounds them
 * off, so no white corner shows on the muted tint or on dark. Decorative:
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
        icon.disc && "rounded-full",
        className
      )}
      source={icon.source}
    />
  );
}
