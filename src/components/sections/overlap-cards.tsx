import { Link } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import type { Picture } from "vite-imagetools";
import { Container } from "@/components/layout/container";
import { ResponsiveImage } from "@/components/layout/responsive-image";
import { buttonVariants } from "@/components/ui/button-variants";
import { cn } from "@/lib/utils";
import type { FileRouteTypes } from "@/routeTree.gen";

interface OverlapCard {
  body: string;
  /** The call to action's label. */
  cta: string;
  /** The italic line above the title ("Te enseñamos a solucionar"). */
  eyebrow: string;
  /**
   * The rest of the call to action's name ("sobre entrenamiento"): "Más
   * información" twice is no link text, so each names where it goes.
   */
  more: string;
  title: string;
  to: FileRouteTypes["to"];
}

/**
 * Two or three white cards whose top half sits above a photo band and the
 * rest over it, as the US and MX homes do with Entrenamiento and
 * Consultoría. Two cards keep to the right half on wide screens, clear of
 * the photo's subject on the left; three take the full width.
 */
export function OverlapCards({
  cards,
  image,
}: Readonly<{
  cards: readonly OverlapCard[];
  /** Decorative (`alt=""`): the cards carry the meaning. */
  image: Picture;
}>) {
  return (
    <section className="relative isolate pb-16 md:pb-24">
      <div className="absolute inset-x-0 top-24 bottom-0 -z-10 md:top-32">
        {/* On dark, no veil: the cards carry the text, so the photo only
            brightens a little, as the heroes' and bands' do. */}
        <ResponsiveImage
          alt=""
          className="absolute inset-0 size-full object-cover dark:brightness-[1.08]"
          sizes="100vw"
          source={image}
        />
      </div>
      <Container>
        <ul
          className={cn(
            "grid gap-6 md:grid-cols-2",
            cards.length > 2 && "lg:grid-cols-3",
            cards.length < 3 && "lg:ml-auto lg:max-w-3xl"
          )}
        >
          {cards.map((card) => (
            <li key={card.title}>
              <article className="bg-card text-card-foreground flex h-full flex-col items-center gap-3 rounded-md px-6 pt-8 pb-6 text-center shadow-xl">
                <p className="font-display text-ink text-xl italic">
                  {card.eyebrow}
                </p>
                <h2 className="font-ui text-statement text-2xl font-medium text-balance">
                  {card.title}
                </h2>
                <p className="text-muted-foreground mb-3">{card.body}</p>
                <Link
                  aria-label={`${card.cta} ${card.more}`}
                  // A label from the page's text can be a whole sentence:
                  // it wraps inside the pill rather than overflow a phone.
                  className={buttonVariants({
                    variant: "brand",
                    className:
                      "mt-auto h-auto min-h-12 py-2 whitespace-normal text-balance",
                  })}
                  to={card.to}
                >
                  {card.cta}
                  {/* The same words in the text, hidden: a crawler reads
                      the link's text, not its aria-label (Lighthouse's
                      link-text fails a bare "Más información"). */}
                  <span className="sr-only"> {card.more}</span>
                  <ChevronRightIcon aria-hidden />
                </Link>
              </article>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
