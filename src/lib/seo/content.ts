import { homePage } from "@/content/fixtures";
import type { Page } from "@/content/schema";
import { isLocaleEnabled } from "@/lib/i18n";
import { m } from "@/paraglide/messages.js";

/**
 * The pages the agent files and the sitemap list. Server only: the content
 * layer parses with Zod, which must stay out of the client bundle.
 */

/** The day brief 01 shipped the placeholder routes. */
const PLACEHOLDER_UPDATED = "2026-11-29";

/** A page brief 01 stubbed for brief 02: what its route renders today. */
function placeholder(
  id: string,
  title: string,
  description: string,
  status: string
): Page {
  return {
    id,
    locale: "es",
    path: `/${id}`,
    title,
    description,
    body: `## ${title}\n\n${description}\n\n${status}`,
    updated: PLACEHOLDER_UPDATED,
  };
}

/**
 * ponytail: the M0 home fixture and main's placeholder routes, with the copy
 * those routes render, until brief 02's content loader lands; swap this for
 * it then.
 */
function pages(): Page[] {
  const es: { locale: "es" } = { locale: "es" };
  const status = m.home_status({}, es);
  return [
    homePage,
    placeholder(
      "consultoria",
      m.nav_consulting({}, es),
      m.consulting_description({}, es),
      status
    ),
    placeholder(
      "entrenamiento",
      m.nav_training({}, es),
      m.training_description({}, es),
      status
    ),
    placeholder(
      "quienes-somos",
      m.nav_about({}, es),
      m.about_description({}, es),
      status
    ),
    placeholder(
      "contacto",
      m.contact_title({}, es),
      m.contact_description({}, es),
      m.contact_intro({}, es)
    ),
    placeholder(
      "aviso-de-privacidad",
      m.privacy_title({}, es),
      m.privacy_description({}, es),
      m.privacy_pending({}, es)
    ),
  ];
}

/** Every public page in an enabled locale. Never /admin or /api. */
export function publicPages(): Page[] {
  return pages().filter((page) => isLocaleEnabled(page.locale));
}
