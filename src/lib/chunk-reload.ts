/**
 * A tab opened before a deploy asks for a lazy chunk that no longer exists.
 * The site shell sits outside every route's error boundary, so it reloads
 * into the current build instead of throwing. Only ever called after a tap
 * or a key, in the browser. Never settles.
 */
export function reloadIntoCurrentBuild(): Promise<never> {
  window.location.reload();
  return new Promise<never>(() => {
    // The page is reloading.
  });
}
