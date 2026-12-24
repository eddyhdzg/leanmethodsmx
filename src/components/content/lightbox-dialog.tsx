import { Dialog } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import type { RefObject } from "react";
import { useCallback, useState } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import type { FullImage } from "./zoomable-image";

/**
 * The lightbox, loaded on the first tap of a zoomable image
 * (zoomable-image.tsx): the image full size over a dark veil, named by its
 * alt text. Base UI's Dialog moves focus in (to the close button), traps it
 * there, locks the page's scroll, closes on Esc or a tap on the veil, and
 * hands focus back to the trigger (`finalFocus`). Centered by its margins,
 * not a transform, so the close button stays fixed to the screen. The image
 * fits the screen; a tap on it (a toggle button, "Ver a tamaño real") shows
 * it at its natural size, scrolling, and another fits it again. Pinch zoom works on a touch screen: the scrolling box allows it,
 * and the site never sets `user-scalable=no`.
 */
export function LightboxDialog({
  alt,
  finalFocus,
  image,
  onOpenChange,
  open,
}: Readonly<{
  alt: string;
  finalFocus: RefObject<HTMLButtonElement | null>;
  image: FullImage;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}>) {
  const [actualSize, setActualSize] = useState(false);
  // Each open starts fitted to the screen.
  const change = useCallback(
    (next: boolean) => {
      setActualSize(false);
      onOpenChange(next);
    },
    [onOpenChange]
  );
  const toggleSize = useCallback(() => setActualSize((actual) => !actual), []);
  return (
    <Dialog.Root onOpenChange={change} open={open}>
      <Dialog.Portal>
        <Dialog.Backdrop className="bg-overlay/85 fixed inset-0 z-50" />
        <Dialog.Popup
          aria-label={alt}
          className="bg-logo-tile fixed inset-0 z-50 m-auto size-fit max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] [touch-action:pan-x_pan-y_pinch-zoom] overflow-auto rounded-md outline-none"
          finalFocus={finalFocus}
        >
          <Dialog.Close
            aria-label={m.ui_close()}
            className={buttonVariants({
              variant: "secondary",
              size: "icon",
              className: "fixed top-3 right-3 z-10 rounded-full shadow-md",
            })}
          >
            <XIcon aria-hidden />
          </Dialog.Close>
          <button
            aria-label={m.zoom_actual_size()}
            aria-pressed={actualSize}
            className={cn(
              "focus-visible:ring-ring block cursor-zoom-in focus-visible:ring-3 focus-visible:outline-hidden",
              actualSize && "cursor-zoom-out"
            )}
            onClick={toggleSize}
            type="button"
          >
            <img
              alt={alt}
              className="block h-auto max-w-none"
              height={image.height}
              src={image.src}
              // Fitted from the size the build knows, so the image has its
              // place before its file comes; `w-auto` would wait for it.
              style={{
                width: actualSize
                  ? image.width
                  : `min(${image.width}px, 100vw - 2rem, (100dvh - 2rem) * ${image.width / image.height})`,
              }}
              width={image.width}
            />
          </button>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
