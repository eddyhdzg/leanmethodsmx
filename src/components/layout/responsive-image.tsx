import type { Picture } from "vite-imagetools";
import { PHONE_MEDIA } from "@/lib/hero-photo";

/** High for the LCP image, low for the others above the fold. */
function fetchPriorityOf(priority: boolean, eager: boolean) {
  if (priority) {
    return "high";
  }
  return eager ? "low" : undefined;
}

/**
 * An image imported with `?picture` (vite.config.ts): AVIF and WebP made at
 * build time, plus the intrinsic width and height so nothing shifts when it
 * loads. Below the fold it loads lazily. `eager` is for an image above the
 * fold that is not the LCP: it loads with the page, at low priority, so it
 * never competes with the hero. `priority` is for the page's one LCP image
 * (its hero): eager, at high priority, and decoded with the frame that
 * first paints it; its route preloads it from the head (`pageHead(data,
 * { hero })`, src/lib/hero-photo.ts). `phone`, a hero's lighter set, is
 * what a viewport under 768 px loads instead: its sources come first, and
 * a browser takes the first that matches.
 *
 *   import photo from "@/assets/aula.jpg?w=390;768&picture";
 *   <ResponsiveImage alt="..." sizes="100vw" source={photo} />
 */
export function ResponsiveImage({
  alt,
  className,
  eager = false,
  phone,
  priority = false,
  sizes,
  source,
}: Readonly<{
  alt: string;
  className?: string;
  eager?: boolean;
  phone?: Picture;
  priority?: boolean;
  sizes?: string;
  source: Picture;
}>) {
  return (
    <picture>
      {Object.entries(phone?.sources ?? {}).map(([format, srcSet]) => (
        <source
          key={`phone-${format}`}
          media={PHONE_MEDIA}
          sizes={sizes}
          srcSet={srcSet}
          type={`image/${format}`}
        />
      ))}
      {Object.entries(source.sources).map(([format, srcSet]) => (
        <source
          key={format}
          sizes={sizes}
          srcSet={srcSet}
          type={`image/${format}`}
        />
      ))}
      <img
        alt={alt}
        className={className}
        decoding={priority ? "sync" : "async"}
        fetchPriority={fetchPriorityOf(priority, eager)}
        height={source.img.h}
        loading={priority || eager ? "eager" : "lazy"}
        src={source.img.src}
        width={source.img.w}
      />
    </picture>
  );
}
