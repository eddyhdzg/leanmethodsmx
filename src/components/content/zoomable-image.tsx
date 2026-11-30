import { ZoomInIcon } from "lucide-react";
import type { ComponentProps, ComponentType, ReactNode } from "react";
import { lazy, Suspense, useCallback, useRef, useState } from "react";
import type { Picture } from "vite-imagetools";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { buttonVariants } from "@/components/ui/button-variants";
import { chunkFallback } from "@/lib/chunk-reload";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import type { LightboxDialog as LightboxPanel } from "./lightbox-dialog";

/**
 * The file the lightbox opens: the original's largest build width, with its
 * natural size (`import full from "./diagrama.png?w=<natural>&lightbox"`,
 * vite.config.ts).
 */
export interface FullImage {
  height: number;
  src: string;
  width: number;
}

// Its own chunk (Base UI's Dialog), fetched on the first open, never with
// the page; the full-size file renders only inside it, so nothing of it
// loads before a tap. A chunk that will not load reloads a stale tab, or
// leaves the page as it was (chunk-reload.ts).
const LightboxDialog = lazy(
  async (): Promise<{
    default: ComponentType<ComponentProps<typeof LightboxPanel>>;
  }> => {
    try {
      const module = await import("./lightbox-dialog");
      return { default: module.LightboxDialog };
    } catch (error) {
      return await chunkFallback(error);
    }
  }
);

/** A trigger's state: its ref (focus returns there), and the lazy dialog. */
function useLightbox(alt: string, full: FullImage) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Mount the dialog (and fetch its chunk) only once it has been asked for.
  const [wanted, setWanted] = useState(false);
  const show = useCallback(() => {
    setWanted(true);
    setOpen(true);
  }, []);
  const dialog = wanted ? (
    <Suspense fallback={null}>
      <LightboxDialog
        alt={alt}
        finalFocus={trigger}
        image={full}
        onOpenChange={setOpen}
        open={open}
      />
    </Suspense>
  ) : null;
  return { dialog, show, trigger };
}

/**
 * A dense image (a diagram, a table drawn as a picture) that a page shows
 * smaller than its natural size: the whole image is a button that opens it
 * full size in a lightbox, its zoom badge in the corner. It keeps the
 * image's width and height, so nothing shifts. Not for photos.
 */
export function ZoomableImage({
  alt,
  className,
  full,
  sizes,
  source,
}: Readonly<{
  alt: string;
  className?: string;
  full: FullImage;
  sizes: string;
  source: Picture;
}>) {
  const { dialog, show, trigger } = useLightbox(alt, full);
  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={m.zoom_image({ alt })}
        className={cn(
          "focus-visible:ring-ring relative block w-full cursor-zoom-in rounded-md focus-visible:ring-3 focus-visible:outline-hidden",
          className
        )}
        onClick={show}
        ref={trigger}
        type="button"
      >
        <ResponsiveImage
          alt={alt}
          className="h-auto w-full rounded-md"
          sizes={sizes}
          source={source}
        />
        <span
          aria-hidden="true"
          className="bg-background text-foreground absolute right-2 bottom-2 inline-flex size-10 items-center justify-center rounded-full shadow-md"
        >
          <ZoomInIcon className="size-5" />
        </span>
      </button>
      {dialog}
    </>
  );
}

/**
 * A text button that opens an image the page shows another way, such as
 * the original drawing of a table the page writes out ("Ver imagen
 * original").
 */
export function ViewImageButton({
  alt,
  children,
  className,
  full,
}: Readonly<{
  alt: string;
  children: ReactNode;
  className?: string;
  full: FullImage;
}>) {
  const { dialog, show, trigger } = useLightbox(alt, full);
  return (
    <>
      <button
        aria-haspopup="dialog"
        className={cn(buttonVariants({ variant: "outline-brand" }), className)}
        onClick={show}
        ref={trigger}
        type="button"
      >
        <ZoomInIcon aria-hidden />
        {children}
      </button>
      {dialog}
    </>
  );
}
