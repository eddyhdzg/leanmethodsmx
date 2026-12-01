import type { Picture } from "vite-imagetools";
import { ResponsiveImage } from "@/components/layout/responsive-image";

/**
 * The rendered width of a tile, three across the page column from 1024 px
 * (Container: 72rem at most, 24 px gutters and gaps); below, one 448 px
 * column, the screen's width less its 16 px gutters on a phone.
 */
const SIZES =
  "(min-width: 1152px) 352px, (min-width: 1024px) calc((100vw - 96px) / 3), (min-width: 480px) 448px, calc(100vw - 32px)";

/**
 * A square photo with a frosted panel over its lower half holding a title
 * and a line or two (the MX home's three methods). The MX photos carry
 * their own frost, to 52.5% of their height: the panel covers it (53% at
 * least), so no second edge shows, and grows with its text; on dark it
 * turns to the card color. Its title is an h2, under the page's h1: MX
 * puts no heading over the three. `lang` names the text's language when
 * it is not the page's (the photo's `alt` is the page's).
 * `eager` for tiles above the fold, which must not wait to lazy-load.
 */
export function PhotoTile({
  body,
  eager = false,
  image,
  lang,
  title,
}: Readonly<{
  body: string;
  eager?: boolean;
  image: { alt: string; source: Picture };
  lang?: string;
  title: string;
}>) {
  return (
    <article className="relative isolate flex aspect-square flex-col justify-end">
      <ResponsiveImage
        alt={image.alt}
        className="absolute inset-0 -z-10 size-full rounded-md object-cover"
        eager={eager}
        sizes={SIZES}
        source={image.source}
      />
      <div
        className="bg-card/80 dark:bg-card/90 flex min-h-[53%] flex-col gap-2 rounded-b-md p-5 backdrop-blur-sm"
        lang={lang}
      >
        <h2 className="font-ui text-ink text-lg font-semibold">{title}</h2>
        <p className="text-muted-foreground text-sm">{body}</p>
      </div>
    </article>
  );
}
