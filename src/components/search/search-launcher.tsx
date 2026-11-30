import type { ComponentProps, ComponentType } from "react";
import { lazy, Suspense, useCallback, useSyncExternalStore } from "react";
import { chunkFallback } from "@/lib/chunk-reload";
import type { CommandPalette as Palette } from "./command-palette";

// Its own chunk (cmdk, the dialog, the ranking), fetched on the first open
// and never with the page; the palette fetches the index then too. If it
// will not load, chunk-reload.ts reloads or shows nothing.
const CommandPalette = lazy(
  async (): Promise<{
    default: ComponentType<ComponentProps<typeof Palette>>;
  }> => {
    try {
      const module = await import("./command-palette");
      return { default: module.CommandPalette };
    } catch (error) {
      return await chunkFallback(error);
    }
  }
);

/**
 * Every search button (search-button.tsx): the header's, the mobile
 * menu's and the 404 page's.
 */
const TRIGGER = "[data-command-trigger]";

/** Input types that hold no text: `/` there is not typing. */
const NOT_TEXT = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) {
    return !NOT_TEXT.has(target.type);
  }
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/** ⌘K and Ctrl+K toggle the palette; `/` opens it, outside a text field. */
function shortcut(event: KeyboardEvent): "toggle" | "open" | null {
  // This runs before React's handlers (both listen on the document, this one
  // from module load), so only a listener added earlier can cancel a key.
  if (event.defaultPrevented || event.isComposing || event.repeat) {
    return null;
  }
  const chord = event.metaKey || event.ctrlKey;
  // Lowercased: Caps Lock turns the key into "K".
  if (
    chord &&
    !(event.altKey || event.shiftKey) &&
    event.key.toLowerCase() === "k"
  ) {
    return "toggle";
  }
  // Shift is allowed: `/` is Shift+7 on a Spanish keyboard.
  if (!(chord || event.altKey) && event.key === "/") {
    return isTextField(event.target) ? null : "open";
  }
  return null;
}

interface SearchState {
  open: boolean;
  /** What opened it, for focus on close. */
  opener: HTMLElement | null;
  /** Counts the opens: the palette remounts, so each search starts empty. */
  session: number;
}

const CLOSED: SearchState = { open: false, opener: null, session: 0 };
let state = CLOSED;
const listeners = new Set<() => void>();

function update(next: SearchState) {
  state = next;
  for (const listener of listeners) {
    listener();
  }
}

function show(from: Element | null) {
  update({
    open: true,
    opener: from instanceof HTMLElement ? from : null,
    session: state.session + 1,
  });
}

/** The palette's `onOpenChange`: it only ever closes itself. */
function setOpen(open: boolean) {
  if (open !== state.open) {
    update({ ...state, open });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot() {
  return state;
}

function closedOnServer() {
  return CLOSED;
}

function onKeyDown(event: KeyboardEvent) {
  const action = shortcut(event);
  if (!action || (action === "open" && state.open)) {
    return;
  }
  event.preventDefault();
  if (state.open) {
    setOpen(false);
  } else {
    show(document.activeElement);
  }
}

function onClick(event: MouseEvent) {
  const trigger =
    event.target instanceof Element ? event.target.closest(TRIGGER) : null;
  if (trigger) {
    show(trigger);
  }
}

// Listening from the moment the module runs, not from an effect: a key or a
// tap before React hydrates still opens the palette once it has. One click
// listener on the document covers every trigger, and runs before React's
// own document listeners, so before any trigger's `onClick`.
if (typeof document !== "undefined") {
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("click", onClick);
  import.meta.hot?.dispose(() => {
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("click", onClick);
  });
}

/**
 * Mounts the search palette on its first open, and again on each open after,
 * so every search starts empty. Lives in the header.
 */
export function SearchLauncher({ email }: Readonly<{ email: string | null }>) {
  const { open, session } = useSyncExternalStore(
    subscribe,
    snapshot,
    closedOnServer
  );

  // Back to what opened it. The mobile menu's button leaves with the menu,
  // so its focus goes to the header's search button instead.
  const finalFocus = useCallback(() => {
    const { opener } = state;
    if (opener?.isConnected) {
      return opener;
    }
    const header = document.querySelector(`header ${TRIGGER}`);
    return header instanceof HTMLElement ? header : true;
  }, []);

  return session > 0 ? (
    <Suspense fallback={null}>
      <CommandPalette
        email={email}
        finalFocus={finalFocus}
        key={session}
        onOpenChange={setOpen}
        open={open}
      />
    </Suspense>
  ) : null;
}
