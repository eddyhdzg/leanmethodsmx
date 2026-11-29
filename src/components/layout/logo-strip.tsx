import type { Picture } from "vite-imagetools";
import { cn } from "@/lib/utils";
import { ResponsiveImage } from "./responsive-image";

/**
 * Client logos, each on a white tile in both themes: the files are drawn for
 * white paper and vanish on the dark background.
 */
export function LogoStrip({
  className,
  label,
  logos,
}: Readonly<{
  className?: string;
  /** Names the list for screen readers ("Empresas que confían en nosotros"). */
  label: string;
  logos: readonly { name: string; source: Picture }[];
}>) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "flex flex-wrap items-center justify-center gap-4 md:gap-6",
        className
      )}
    >
      {logos.map((logo) => (
        <li className="bg-logo-tile rounded-lg px-4 py-3" key={logo.name}>
          <ResponsiveImage
            alt={logo.name}
            className="h-10 w-auto object-contain"
            sizes="10rem"
            source={logo.source}
          />
        </li>
      ))}
    </ul>
  );
}
