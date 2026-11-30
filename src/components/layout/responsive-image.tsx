import { preload } from "react-dom";
import type { Picture } from "vite-imagetools";

/**
 * An image imported with `?picture` (vite.config.ts): AVIF and WebP made at
 * build time, plus the intrinsic width and height so nothing shifts when it
 * loads. Below the fold it loads lazily. `eager` is for an image above the
 * fold that is not the LCP: it loads with the page, at low priority, so it
 * never competes with the hero. `priority` is for the page's one LCP image
 * (its hero): eager, at high priority, decoded with the frame that first
 * paints it, and preloaded from the head with the srcset and sizes of its
 * first source (AVIF), so the browser fetches it before it reaches the
 * `<img>`.
 *
 *   import photo from "@/assets/aula.jpg?w=390;768&picture";
 *   <ResponsiveImage alt="..." sizes="100vw" source={photo} />
 */
/** High for the LCP image, low for the others above the fold. */
function fetchPriorityOf(priority: boolean, eager: boolean) {
  if (priority) {
    return "high";
  }
  return eager ? "low" : undefined;
}

export function ResponsiveImage({
  alt,
  className,
  eager = false,
  priority = false,
  sizes,
  source,
}: Readonly<{
  alt: string;
  className?: string;
  eager?: boolean;
  priority?: boolean;
  sizes?: string;
  source: Picture;
}>) {
  const [first] = Object.entries(source.sources);
  if (priority && first) {
    // React hoists it into the prerendered <head>, once per page.
    preload(source.img.src, {
      as: "image",
      fetchPriority: "high",
      imageSizes: sizes,
      imageSrcSet: first[1],
      type: `image/${first[0]}`,
    });
  }
  return (
    <picture>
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
