import type { FunctionComponent } from "react";
import { useEffect } from "react";

/** What Chrome, Firefox and Safari say when a dynamic import's file is gone. */
const STALE_CHUNK_RE =
  /^(?:Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed)/u;

/**
 * A tab opened before a deploy asks for a chunk that no longer exists:
 * reload into the current build. Only for that error, only online, and once
 * a session for a page and a file, so a file that never loads (blocked, or
 * missing from a deploy) shows its error instead of reloading forever.
 * Browser only. Returns whether the page reloads.
 */
export function reloadForStaleChunk(error: unknown): boolean {
  if (
    !(
      navigator.onLine &&
      error instanceof Error &&
      STALE_CHUNK_RE.test(error.message)
    )
  ) {
    return false;
  }
  const key = `chunk-reload:${location.pathname}:${error.message}`;
  try {
    if (sessionStorage.getItem(key)) {
      return false;
    }
    sessionStorage.setItem(key, "1");
  } catch {
    // No storage, no guard: the error shows rather than risk a loop.
    return false;
  }
  location.reload();
  return true;
}

/**
 * The catch of a page block the server renders in place and the browser
 * loads lazily (createIsomorphicFn): a chunk gone after a deploy reloads
 * into the current build, and any other failure keeps what the page shows.
 * The promise never settles, so React leaves the prerendered markup as it
 * is rather than handing the whole page to the route's error boundary.
 */
export function keepPrerendered(error: unknown): Promise<never> {
  reloadForStaleChunk(error);
  return new Promise(() => {
    // Hydration waits on this block for good; its HTML stays.
  });
}

/** The props of the shell's lazy pieces: the palette and the mobile menu. */
interface Openable {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

/** A lazy shell piece whose chunk would not load: nothing, and closed. */
function Unloaded({ onOpenChange, open }: Readonly<Openable>) {
  useEffect(() => {
    if (open) {
      onOpenChange(false);
    }
  }, [onOpenChange, open]);
  return null;
}

/**
 * The catch of a lazy shell piece. The shell sits outside every route's
 * error boundary, so it never throws: a chunk gone after a deploy reloads
 * into the current build (the promise never settles), and anything else
 * (offline, a file that keeps failing) renders nothing, so the page, a
 * half-filled lead form included, stays as it was. Only ever called after a
 * tap or a key, in the browser.
 */
export function chunkFallback(
  error: unknown
): Promise<{ default: FunctionComponent<Openable> }> {
  if (reloadForStaleChunk(error)) {
    return new Promise(() => {
      // The page is reloading.
    });
  }
  return Promise.resolve({ default: Unloaded });
}
