import type { Locale, Program } from "@/content/schema";
import { m } from "@/paraglide/messages.js";

/**
 * Each belt's `fechas-*` photo (src/assets/fotos/entrenamiento/) is a class
 * with the belt's name printed across it. Upgrade a Black Belt has none of
 * its own: it shows the Black Belt's, the belt it leads to.
 */
const SHOWS: Readonly<Record<string, string>> = {
  "upgrade-black-belt": "black-belt",
};

/** The program whose `fechas-*` photo `slug`'s card and hero show. */
export function photoSlug(slug: string): string {
  return SHOWS[slug] ?? slug;
}

/**
 * That photo's alt text in `locale`: the class under the printed name, which
 * the program data spells. A name the data lacks leaves the photo
 * decorative, never a placeholder.
 */
export function beltPhotoAlt(
  programs: readonly Program[],
  slug: string,
  locale: Locale
): string {
  const shown = programs.find((program) => program.slug === photoSlug(slug));
  return shown ? m.training_belt_alt({ belt: shown.name }, { locale }) : "";
}
