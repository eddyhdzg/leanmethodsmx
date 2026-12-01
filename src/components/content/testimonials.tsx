import type { Testimonial } from "@/content/schema";
import { initials } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import { localizeHref } from "@/paraglide/runtime.js";

function Avatar({ testimonial }: Readonly<{ testimonial: Testimonial }>) {
  if (testimonial.photo) {
    return (
      <img
        alt=""
        className="size-12 rounded-full object-cover"
        decoding="async"
        height={48}
        loading="lazy"
        src={testimonial.photo}
        width={48}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="font-ui bg-secondary text-secondary-foreground flex size-12 items-center justify-center rounded-full font-semibold"
    >
      {initials(testimonial.name)}
    </span>
  );
}

/**
 * A testimonial as the Sheet holds it, in Spanish on English pages too:
 * marked `es-MX` (the Sheet has no English column).
 */
function Quote({ testimonial }: Readonly<{ testimonial: Testimonial }>) {
  const byline = [testimonial.role, testimonial.company]
    .filter(Boolean)
    .join(", ");
  return (
    <figure
      className="bg-card text-card-foreground flex h-full flex-col gap-4 rounded-lg border p-6"
      lang="es-MX"
    >
      <blockquote className="flex-1 text-lg">
        <p>{testimonial.text}</p>
      </blockquote>
      <figcaption className="flex items-center gap-3">
        <Avatar testimonial={testimonial} />
        <span className="font-ui">
          <span className="block font-semibold">{testimonial.name}</span>
          {byline ? (
            <span className="text-muted-foreground block text-sm">
              {byline}
            </span>
          ) : null}
        </span>
      </figcaption>
    </figure>
  );
}

/** The full section's anchor on /quienes-somos, the same in both languages,
 * as the sections' are (content/sources.json). */
const ANCHOR = "casos-de-exito";

/**
 * Approved testimonials (`permiso = sí` in the Sheet). With none, nothing
 * renders: no heading, no empty state. `limit` and `more` make the home
 * page's highlight, which links to the full section on /quienes-somos.
 */
export function Testimonials({
  items,
  limit,
  more = false,
}: Readonly<{ items: Testimonial[]; limit?: number; more?: boolean }>) {
  if (items.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby={more ? undefined : ANCHOR} className="mt-16">
      <h2
        className="font-ui scroll-mt-24 text-2xl font-semibold"
        id={more ? undefined : ANCHOR}
      >
        {m.testimonials_title()}
      </h2>
      <ul className="mt-6 grid gap-6 md:grid-cols-2">
        {items.slice(0, limit).map((testimonial) => (
          <li key={`${testimonial.name}-${testimonial.text.slice(0, 32)}`}>
            <Quote testimonial={testimonial} />
          </li>
        ))}
      </ul>
      {more ? (
        <p className="font-ui mt-6">
          <a
            className="text-primary inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            href={localizeHref(`/quienes-somos#${ANCHOR}`)}
          >
            {m.testimonials_more()}
          </a>
        </p>
      ) : null}
    </section>
  );
}
