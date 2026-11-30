import type { MouseEvent } from "react";

/**
 * An in-page link's jump, done by hand: scroll to its target and move focus
 * there, as the browser would, but without changing the hash, which the
 * router takes for a navigation and answers by fetching the page's data
 * again. The target takes focus without a ring (`tabindex="-1"`, given if
 * it has none). Before hydration the plain link jumps.
 */
export function jumpWithoutHash(event: MouseEvent<HTMLAnchorElement>) {
  const id = decodeURIComponent(event.currentTarget.hash.slice(1));
  const target = id ? document.querySelector(`#${CSS.escape(id)}`) : null;
  if (!(target instanceof HTMLElement)) {
    return;
  }
  event.preventDefault();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: still ? "auto" : "smooth" });
  if (!target.hasAttribute("tabindex")) {
    target.setAttribute("tabindex", "-1");
  }
  target.focus({ preventScroll: true });
}
