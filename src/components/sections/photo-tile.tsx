import type { Picture } from "vite-imagetools";
import { ResponsiveImage } from "@/components/layout/responsive-image";

/**
 * A square photo with a frosted panel over its lower half holding a title
 * and a line or two (the MX home's three methods). The panel grows with
 * its text; on dark it turns to the card color. `lang` names the text's
 * language when it is not the page's (the photo's `alt` is the page's).
 */
export function PhotoTile({
  body,
  image,
  lang,
  title,
}: Readonly<{
  body: string;
  image: { alt: string; source: Picture };
  lang?: string;
  title: string;
}>) {
  return (
    <article className="relative isolate flex aspect-square flex-col justify-end">
      <ResponsiveImage
        alt={image.alt}
        className="absolute inset-0 -z-10 size-full rounded-md object-cover"
        sizes="(min-width: 768px) 33vw, 100vw"
        source={image.source}
      />
      <div
        className="bg-card/80 dark:bg-card/90 flex min-h-1/2 flex-col gap-2 rounded-b-md p-5 backdrop-blur-sm"
        lang={lang}
      >
        <h2 className="font-ui text-ink text-lg font-semibold">{title}</h2>
        <p className="text-muted-foreground text-sm">{body}</p>
      </div>
    </article>
  );
}
