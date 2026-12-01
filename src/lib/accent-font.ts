/**
 * The class that holds Newsreader italic (`font-display`, the accent voice of
 * pills, taglines and eyebrows) back until the hero has painted. While it is
 * on <html>, app.css draws `.font-display` in its metric-matched fallback, so
 * the browser does not fetch the 24 KB font while the hero photo, the
 * stylesheet and the body fonts load: on a slow phone it raced the photo,
 * the page's LCP. Two frames after `load` (the hero is loaded by then, the
 * first frame paints it, the second lets it reach the screen) the class
 * goes, the font loads, and the italic swaps in at the fallback's size (no
 * shift). Without JavaScript the class never lands and the font loads as
 * any other.
 */
export const ACCENT_FONT_PENDING = "accent-font-pending";

/**
 * Inlined in <head> (__root.tsx), so the class is on before the body parses.
 * A block, so its name stays out of the page's globals.
 */
export const ACCENT_FONT_SCRIPT = `{let c=document.documentElement.classList;c.add("${ACCENT_FONT_PENDING}");addEventListener("load",()=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>c.remove("${ACCENT_FONT_PENDING}")))),{once:true})}`;
