import type { ComponentProps } from "react";
import type { Picture } from "vite-imagetools";

/** Viewports under 768 px, phones: they get a hero's lighter set. */
export const PHONE_MEDIA = "(max-width: 767px)";
const WIDE_MEDIA = "(min-width: 768px)";

/**
 * A page's hero photo, its LCP, as two sets of files: 390 and 768 px wide
 * at a lower AVIF quality for a phone, the full widths for anything wider.
 * Both fill the viewport's width (`sizes="100vw"`).
 *
 * The phone set is light on purpose: on a 2x or 3x phone the 768 px file
 * paints a crop of the photo (object-cover in a hero at least 360 px tall)
 * a little soft. A 1170 px file would sharpen it but cost the LCP and the
 * 600 KB a 390 px phone at 3x may download (photo-heroes.spec.ts).
 */
export interface HeroPhoto {
  phone: Picture;
  wide: Picture;
}

/**
 * A `<link rel="preload">` per set for the hero's AVIF, so the photo
 * downloads beside the stylesheet. Each matches its `<source>` (media,
 * srcset and sizes), so no browser fetches the photo twice; one without
 * AVIF skips them for the `type`.
 */
export function heroPreloadLinks(hero: HeroPhoto): ComponentProps<"link">[] {
  return [
    { media: PHONE_MEDIA, picture: hero.phone },
    { media: WIDE_MEDIA, picture: hero.wide },
  ].flatMap(({ media, picture }) => {
    const srcSet = picture.sources.avif;
    return srcSet
      ? [
          {
            rel: "preload",
            as: "image",
            type: "image/avif",
            media,
            imageSrcSet: srcSet,
            imageSizes: "100vw",
            fetchPriority: "high",
          },
        ]
      : [];
  });
}
