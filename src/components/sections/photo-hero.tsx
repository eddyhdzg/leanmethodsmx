import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Picture } from "vite-imagetools";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { buttonVariants } from "@/components/ui/button-variants";
import { jumpWithoutHash } from "@/lib/jump";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

/** Where the hero's chevron lands: the top of whatever follows the hero. */
const HERO_NEXT_ID = "siguiente";

// Every line is 24 px or more, so AA asks 3:1 of it. Measured on the hero
// photos at 390 and 1440 px, at the lightest or darkest 2% of the pixels
// under the text (the text hidden, its shadow too).
//
// On dark, one scrim, behind the text only (`scrim-text`, app.css): above
// and below the text the photo stays clear, its corners too, the photo
// itself a little brighter, and a shadow on the light text. The photo is
// never veiled whole.
const DARK_TEXT =
  "dark:text-on-photo dark:text-shadow-lg dark:text-shadow-overlay";
const TONES = {
  // On the photo's own light side (home, about): navy, and the subtitle in
  // ink, no veil. Worst spot: 3.9:1 navy, 3.3:1 ink (the about clouds).
  light: {
    veil: "",
    text: cn("text-primary", DARK_TEXT),
    subtitle: "text-ink dark:text-on-photo",
    strip: "",
    scrim: "dark:scrim-text",
  },
  // White on a navy veil (contact, training): 5.2:1 at worst.
  overlay: {
    veil: "bg-overlay/60 dark:bg-transparent",
    text: cn("text-band-foreground", DARK_TEXT),
    subtitle: "",
    strip: "",
    scrim: "dark:scrim-text",
  },
  // White on a solid navy band across the photo's middle, where the
  // program photos print their belt's name: the band hides it, the page's
  // title in its place (a translucent one let the letters show through).
  // The name spans 42 to 59% of the photo's height, so where the photo
  // fits the screen's width (16:9) the band is 11vw tall at least. On
  // dark, a card with a steel top edge, as Band's navy: the band holds the
  // text, so the photo around it takes no veil.
  band: {
    veil: "bg-overlay/30 dark:bg-transparent",
    text: "text-band-foreground",
    subtitle: "",
    strip:
      "bg-band dark:border-brand-steel flex min-h-[11vw] items-center py-6 md:py-8 dark:border-t-2",
    scrim: "",
  },
};

/**
 * A page's top: a full-bleed photo (its LCP image, loaded eagerly at high
 * priority), the page's h1 in centered light caps, a sans subtitle, the
 * italic tagline, and a chevron that scrolls to what comes next, or, with
 * `next`, a pill naming where it goes (the MX page's own link). On dark,
 * the photo brightens a little and one scrim, behind the text only, keeps
 * the now light text readable.
 */
export function PhotoHero({
  className,
  image,
  next,
  subtitle,
  tagline,
  title,
  tone = "light",
}: Readonly<{
  className?: string;
  /**
   * `alt` describes the photo, in the page's language. `phone`, a lighter
   * set for viewports under 768 px (src/lib/hero-photo.ts).
   */
  image: { alt: string; phone?: Picture; source: Picture };
  /**
   * A labelled link in place of the bare chevron: `href`, an anchor on the
   * page (`#nuestras-raices`). A pill, so its text holds its contrast over
   * any part of the photo.
   */
  next?: { href: string; label: string };
  subtitle?: ReactNode;
  tagline?: ReactNode;
  title: ReactNode;
  tone?: keyof typeof TONES;
}>) {
  const colors = TONES[tone];
  return (
    <>
      {/* A query container: the scrim measures the photo by its width
          (`100cqw`, `scrim-text` in app.css). */}
      <section
        className={cn(
          "@container relative isolate flex min-h-90 items-center overflow-hidden py-14 md:min-h-140",
          className
        )}
      >
        <ResponsiveImage
          alt={image.alt}
          className="absolute inset-0 -z-10 size-full object-cover dark:brightness-[1.08]"
          phone={image.phone}
          priority
          sizes="100vw"
          source={image.source}
        />
        {colors.veil ? (
          <div
            aria-hidden="true"
            className={cn("absolute inset-0 -z-10", colors.veil)}
          />
        ) : null}
        <div className={cn("w-full", colors.strip)}>
          <Container
            className={cn(
              "flex flex-col items-center text-center",
              colors.text
            )}
          >
            {/* The text's own box, as wide as its widest line (the column
                once a line wraps): on dark, the scrim sits behind it. */}
            <div
              className={cn("flex flex-col items-center gap-4", colors.scrim)}
            >
              <h1 className="font-display-caps text-balance">{title}</h1>
              {subtitle ? (
                <p
                  className={cn(
                    "font-ui text-2xl font-medium text-balance md:text-[1.75rem]",
                    colors.subtitle
                  )}
                >
                  {subtitle}
                </p>
              ) : null}
              {tagline ? (
                <p className="font-display mt-4 text-2xl text-balance italic md:text-[1.75rem]">
                  {tagline}
                </p>
              ) : null}
              {next ? (
                <a
                  className={buttonVariants({
                    variant: "brand",
                    className: "mt-4 h-auto min-h-12 py-2 whitespace-normal",
                  })}
                  href={next.href}
                  // The router would refetch the page on a hash change.
                  onClick={jumpWithoutHash}
                >
                  {next.label}
                  <ChevronDownIcon aria-hidden />
                </a>
              ) : (
                <a
                  aria-label={m.hero_next()}
                  className={cn(
                    "focus-visible:ring-ring inline-flex size-11 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:outline-hidden",
                    colors.subtitle
                  )}
                  href={`#${HERO_NEXT_ID}`}
                  onClick={jumpWithoutHash}
                >
                  <ChevronDownIcon aria-hidden className="size-9" />
                </a>
              )}
            </div>
          </Container>
        </div>
      </section>
      <div className="outline-none" id={HERO_NEXT_ID} tabIndex={-1} />
    </>
  );
}
