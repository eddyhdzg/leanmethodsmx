/**
 * Light by default; dark only when the visitor picked it. The choice lives in
 * localStorage under THEME_KEY, and the site never reads prefers-color-scheme.
 */
const THEME_KEY = "theme";

/**
 * Inlined in <head> (__root.tsx): puts `.dark` on <html> before the first
 * paint, and only when it was stored, so a reload in dark never flashes light.
 * Wrapped in try: storage can throw (blocked cookies, some private modes).
 */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

const listeners = new Set<() => void>();

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isDarkTheme(): boolean {
  return document.documentElement.classList.contains("dark");
}

/** Light is the absence of a choice, so clearing storage returns to light. */
export function setDarkTheme(dark: boolean): void {
  document.documentElement.classList.toggle("dark", dark);
  try {
    if (dark) {
      localStorage.setItem(THEME_KEY, "dark");
    } else {
      localStorage.removeItem(THEME_KEY);
    }
  } catch {
    // Storage blocked: the class still changes, only for this page view.
  }
  for (const listener of listeners) {
    listener();
  }
}
