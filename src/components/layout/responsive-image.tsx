import type { Picture } from "vite-imagetools";

/**
 * An image imported with `?picture` (vite.config.ts): AVIF and WebP made at
 * build time, plus the intrinsic width and height so nothing shifts when it
 * loads. Only the LCP image (a hero) sets `priority`; every other image is
 * lazy.
 *
 *   import photo from "@/assets/aula.jpg?w=640;1280&picture";
 *   <ResponsiveImage alt="..." sizes="100vw" source={photo} />
 */
export function ResponsiveImage({
  alt,
  className,
  priority = false,
  sizes,
  source,
}: Readonly<{
  alt: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
  source: Picture;
}>) {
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
        decoding="async"
        fetchPriority={priority ? "high" : undefined}
        height={source.img.h}
        loading={priority ? "eager" : "lazy"}
        src={source.img.src}
        width={source.img.w}
      />
    </picture>
  );
}
