import { m } from "@/paraglide/messages.js";
import type { FileRouteTypes } from "@/routeTree.gen";

interface NavLink {
  /** A message, called at render so it follows the request's locale. */
  label: () => string;
  to: FileRouteTypes["to"];
}

/** The main navigation, in order: the header, the mobile menu, the footer. */
export const NAV_LINKS: readonly NavLink[] = [
  { to: "/", label: m.nav_home },
  { to: "/consultoria", label: m.nav_consulting },
  { to: "/entrenamiento", label: m.nav_training },
  { to: "/quienes-somos", label: m.nav_about },
  { to: "/contacto", label: m.nav_contact },
];
