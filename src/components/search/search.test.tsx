import type { ComponentProps, ReactNode } from "react";
import { act, createContext, use, useEffect } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Ui from "@/components/ui/command";
import { normalize } from "@/lib/search/normalize";
import type { SearchDoc, SearchIndex, SearchKind } from "@/lib/search/score";
import type { Locale } from "@/paraglide/runtime.js";
import type { CommandPalette } from "./command-palette";

// The launcher and the palette together, from the key to where a row leads,
// on React's own client. The unit project runs in Node, without a DOM, so
// the page is a stand-in, and so are cmdk and Base UI's dialog: they record
// what the palette hands them. What those two do with it (arrows, Enter,
// Esc, focus, the empty message on screen) runs in a real browser, in
// e2e/search.spec.ts.

const HEADER_TRIGGER = "header [data-command-trigger]";
/** A row's lines, its title and then its hint (command-palette.tsx `Item`). */
const LINE = /<span class="[^"]*truncate[^"]*">(?<text>[^<]*)<\/span>/gu;
const EMAIL = "contacto@example.com";

/** The dialog's props, as the palette hands them on. */
type DialogProps = Omit<ComponentProps<typeof CommandPalette>, "email"> & {
  children: ReactNode;
};

interface Row {
  group: ReactNode;
  hint: string | null;
  select: () => void;
  title: string;
}

/** What is mounted now, as the stand-ins below recorded it. */
const shown: {
  dialog: DialogProps | null;
  empty: ReactNode;
  input: ComponentProps<typeof Ui.CommandInput> | null;
  rows: Map<string, Row>;
} = { dialog: null, empty: null, input: null, rows: new Map() };

const GroupHeading = createContext<ReactNode>(null);

vi.mock("@/components/ui/command", () => ({
  Command: ({ children }: ComponentProps<typeof Ui.Command>) => children,
  CommandDialog: (props: DialogProps) => {
    useEffect(() => {
      shown.dialog = props;
    });
    return props.open ? props.children : null;
  },
  CommandEmpty: ({ children }: ComponentProps<typeof Ui.CommandEmpty>) => {
    useEffect(() => {
      shown.empty = children;
      return () => {
        shown.empty = null;
      };
    });
    return null;
  },
  CommandGroup: ({
    children,
    heading,
  }: ComponentProps<typeof Ui.CommandGroup>) => (
    <GroupHeading value={heading}>{children}</GroupHeading>
  ),
  CommandInput: (props: ComponentProps<typeof Ui.CommandInput>) => {
    useEffect(() => {
      shown.input = props;
    });
    return null;
  },
  CommandItem: ({
    children,
    onSelect,
    value = "",
  }: ComponentProps<typeof Ui.CommandItem>) => {
    const group = use(GroupHeading);
    useEffect(() => {
      const [title = "", hint = null] = [
        ...renderToStaticMarkup(children).matchAll(LINE),
      ].map((line) => line.groups?.text ?? "");
      const select = () => onSelect?.(value);
      shown.rows.set(value, { group, hint, select, title });
      return () => {
        shown.rows.delete(value);
      };
    });
    return null;
  },
  CommandList: ({ children }: ComponentProps<typeof Ui.CommandList>) =>
    children,
}));

const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  useRouterState: () => "/",
}));

/** An element of the stand-in page. React's own go nowhere: none is read. */
class StubElement extends EventTarget {
  readonly appendChild = vi.fn();
  readonly insertBefore = vi.fn();
  isConnected = true;
  isContentEditable = false;
  readonly namespaceURI = "http://www.w3.org/1999/xhtml";
  readonly nodeName: string;
  readonly nodeType = 1;
  readonly ownerDocument = document;
  readonly removeChild = vi.fn();
  readonly setAttribute = vi.fn();
  readonly style = { display: "" };
  readonly tagName: string;
  textContent = "";
  /** The search button this is, or sits in. */
  trigger: StubElement | null = null;
  readonly type: string;

  constructor(tagName = "DIV", type = "") {
    super();
    this.nodeName = tagName;
    this.tagName = tagName;
    this.type = type;
  }

  closest(): StubElement | null {
    return this.trigger;
  }
}

/** The right side of `instanceof` for one kind of element. */
const elementKind = (tagName: string) => ({
  [Symbol.hasInstance]: (value: unknown) =>
    value instanceof StubElement && value.tagName === tagName,
});

interface StubPage extends EventTarget {
  activeElement: StubElement | null;
  /** The classes on <html>. */
  classes: Set<string>;
  headerButton: StubElement | null;
}

function stubPage(): StubPage {
  const classes = new Set<string>();
  const stub: StubPage = Object.assign(new EventTarget(), {
    activeElement: null,
    classes,
    createElement: (tagName: string) => new StubElement(tagName.toUpperCase()),
    documentElement: {
      classList: {
        contains: (name: string) => classes.has(name),
        toggle: (name: string, on: boolean) =>
          on ? classes.add(name) : classes.delete(name),
      },
    },
    headerButton: null,
    querySelector: (selector: string) =>
      selector === HEADER_TRIGGER ? stub.headerButton : null,
  });
  return stub;
}

/** A search button, and the icon inside it that a tap lands on. */
function searchButton() {
  const button = new StubElement();
  const icon = new StubElement();
  button.trigger = button;
  icon.trigger = button;
  return { button, icon };
}

function doc(
  kind: SearchKind,
  path: string,
  title: string,
  snippet: string,
  end: string | null = null
): SearchDoc {
  const match = {
    title: normalize(title),
    headings: "",
    text: normalize(snippet),
  };
  return { end, kind, match, path, snippet, title };
}

const GREEN = "/entrenamiento/green-belt";
const PLANNING = "/consultoria/planeacion-estrategica";
const OVER = "2020-01-10";
const UPCOMING = "2999-01-16";
const INDEXES: Record<Locale, SearchIndex> = {
  es: {
    locale: "es",
    docs: [
      doc("page", "/quienes-somos", "Quiénes somos", "Expertos en Green Belt."),
      doc("page", PLANNING, "Planeación estratégica", "Hoshin Kanri."),
      doc("page", "/admin", "Panel", "Privado."),
      doc("program", GREEN, "Green Belt", "54 horas."),
      doc("cohort", GREEN, "Green Belt", "Del 12 al 16 de enero.", UPCOMING),
      doc("cohort", GREEN, "Green Belt", "Del 6 al 10 de enero.", OVER),
    ],
  },
  en: {
    locale: "en",
    docs: [
      doc("page", "/quienes-somos", "About us", "Green Belt experts."),
      doc("page", PLANNING, "Strategic planning", "Hoshin Kanri."),
      doc("program", GREEN, "Green Belt", "54 hours."),
      doc("cohort", GREEN, "Green Belt", "January 12 to 16.", UPCOMING),
    ],
  },
};

let page: StubPage;
let root: Root;
const fetchIndex = vi.fn<(url: string) => Promise<unknown>>();
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", globalThis);
  page = stubPage();
  vi.stubGlobal("document", page);
  for (const name of ["Element", "HTMLElement", "HTMLDivElement"]) {
    vi.stubGlobal(name, StubElement);
  }
  vi.stubGlobal("HTMLInputElement", elementKind("INPUT"));
  vi.stubGlobal("HTMLTextAreaElement", elementKind("TEXTAREA"));
  vi.stubGlobal("HTMLSelectElement", elementKind("SELECT"));
  vi.stubGlobal("HTMLIFrameElement", elementKind("IFRAME"));
  vi.stubGlobal("location", { origin: "https://example.com" });
  vi.stubGlobal("localStorage", { removeItem: vi.fn(), setItem: vi.fn() });
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  vi.stubGlobal("fetch", fetchIndex);
  writeText.mockResolvedValue();
  fetchIndex.mockImplementation((url) => {
    const index = url === "/search/en.json" ? INDEXES.en : INDEXES.es;
    return Promise.resolve({ json: () => Promise.resolve(index), ok: true });
  });
});

afterEach(async () => {
  await act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  Object.assign(shown, { dialog: null, empty: null, input: null });
});

/** Lets the palette's code load, then the index, each drawn as it lands. */
async function settle() {
  await act(() => vi.dynamicImportSettled());
  await act(() => vi.dynamicImportSettled());
}

/** A page view: the launcher's code runs, and nothing is open or fetched. */
async function load(locale: Locale = "es") {
  vi.resetModules();
  const { overwriteGetLocale } = await import("@/paraglide/runtime.js");
  overwriteGetLocale(() => locale);
  const { SearchLauncher } = await import("./search-launcher");
  root = createRoot(new HTMLDivElement());
  return async (email: string | null = null) => {
    await act(() => root.render(<SearchLauncher email={email} />));
    await settle();
  };
}

async function visit(locale: Locale = "es", email: string | null = null) {
  const hydrate = await load(locale);
  await hydrate(email);
}

/** Sends the document an event as `target` would. Whether it was handled. */
async function send(
  type: "click" | "keydown",
  target: StubElement | null,
  fields: Partial<KeyboardEvent> = {}
): Promise<boolean> {
  const event = new Event(type, { cancelable: true });
  Object.defineProperties(event, {
    target: { value: target },
    ...Object.fromEntries(
      Object.entries(fields).map(([name, value]) => [name, { value }])
    ),
  });
  await act(() => {
    document.dispatchEvent(event);
  });
  await settle();
  return event.defaultPrevented;
}

const press = (
  keys: Partial<KeyboardEvent>,
  target: StubElement | null = null
) => send("keydown", target, keys);
const click = (target: StubElement) => send("click", target);
const isOpen = () => shown.dialog?.open ?? false;
const rows = () => [...shown.rows.values()];
const titles = () => rows().map((row) => row.title);
/** The groups on screen, in order, each with its rows' titles. */
const groups = () =>
  [...new Set(rows().map((row) => row.group))].map((group) => [
    group,
    ...rows()
      .filter((row) => row.group === group)
      .map((row) => row.title),
  ]);

const COMMAND_K = { key: "k", metaKey: true };

/** Esc, as Base UI's dialog reports it. */
async function pressEscape() {
  await act(() => shown.dialog?.onOpenChange(false));
}

async function enter(query: string) {
  await act(() => shown.input?.onValueChange?.(query));
}

/** Enter or a tap on the row, as cmdk reports either. */
async function choose(title: string) {
  await act(() => {
    rows()
      .find((row) => row.title === title)
      ?.select();
    return vi.dynamicImportSettled();
  });
  await settle();
}

describe("opening and closing", () => {
  it.each([
    { keys: COMMAND_K, name: "⌘K" },
    { keys: { ctrlKey: true, key: "k" }, name: "Ctrl+K" },
    { keys: { ctrlKey: true, key: "K" }, name: "Ctrl+K with Caps Lock" },
  ])("$name opens the palette, and closes it again", async ({ keys }) => {
    await visit();
    expect(isOpen()).toBe(false);
    expect(await press(keys)).toBe(true);
    expect(isOpen()).toBe(true);
    // The browser never sees the key, in a text field either.
    expect(await press(keys, new StubElement("INPUT", "text"))).toBe(true);
    expect(isOpen()).toBe(false);
  });

  it("/ opens it, typed as Shift+7 too, and is a character once it is open", async () => {
    await visit();
    expect(await press({ key: "/", shiftKey: true })).toBe(true);
    expect(isOpen()).toBe(true);
    expect(await press({ key: "/" }, new StubElement("INPUT", "text"))).toBe(
      false
    );
    expect(isOpen()).toBe(true);
  });

  it.each([
    { field: () => new StubElement("INPUT", "text"), name: "a text input" },
    { field: () => new StubElement("TEXTAREA"), name: "a textarea" },
    { field: () => new StubElement("SELECT"), name: "a select" },
    {
      field: () =>
        Object.assign(new StubElement(), { isContentEditable: true }),
      name: "editable text",
    },
  ])("/ stays a character in $name", async ({ field }) => {
    await visit();
    expect(await press({ key: "/" }, field())).toBe(false);
    expect(isOpen()).toBe(false);
  });

  it("/ opens it from an input that takes no text", async () => {
    await visit();
    const checkbox = new StubElement("INPUT", "checkbox");
    expect(await press({ key: "/" }, checkbox)).toBe(true);
    expect(isOpen()).toBe(true);
  });

  it.each([
    { keys: { key: "k" }, name: "a bare k" },
    { keys: { ...COMMAND_K, shiftKey: true }, name: "⇧⌘K" },
    { keys: { ...COMMAND_K, altKey: true }, name: "⌥⌘K" },
    { keys: { ctrlKey: true, key: "/" }, name: "Ctrl+/" },
    { keys: { altKey: true, key: "/" }, name: "Alt+/" },
    { keys: { ...COMMAND_K, repeat: true }, name: "a held ⌘K" },
    { keys: { isComposing: true, key: "/" }, name: "/ inside an IME" },
    { keys: { ...COMMAND_K, defaultPrevented: true }, name: "a taken ⌘K" },
  ])("leaves $name alone", async ({ keys }) => {
    await visit();
    await press(keys);
    expect(isOpen()).toBe(false);
    expect(fetchIndex).not.toHaveBeenCalled();
  });

  it("a click on a search button, or on its icon, opens it; one elsewhere does not", async () => {
    await visit();
    await click(new StubElement());
    expect(isOpen()).toBe(false);
    const { button, icon } = searchButton();
    await click(button);
    expect(isOpen()).toBe(true);
    await pressEscape();
    await click(icon);
    expect(isOpen()).toBe(true);
  });

  it("a key pressed before the page hydrates opens it once it has", async () => {
    const hydrate = await load();
    await press(COMMAND_K);
    expect(isOpen()).toBe(false);
    await hydrate();
    expect(isOpen()).toBe(true);
  });

  it("Esc closes it, and the next open starts empty on the same index", async () => {
    await visit();
    await press(COMMAND_K);
    await enter("green");
    expect(shown.input?.value).toBe("green");
    await pressEscape();
    expect(isOpen()).toBe(false);
    expect(rows()).toEqual([]);
    await press(COMMAND_K);
    expect(isOpen()).toBe(true);
    expect(shown.input?.value).toBe("");
    expect(fetchIndex).toHaveBeenCalledOnce();
  });

  it("gives focus back to what opened it, or to the header's button if that left", async () => {
    await visit();
    const focus = () => {
      const target = shown.dialog?.finalFocus;
      return typeof target === "function" ? target("keyboard") : null;
    };
    const { button, icon } = searchButton();
    await click(icon);
    expect(focus()).toBe(button);
    await pressEscape();

    // Opened with a key: what had focus gets it back.
    const link = new StubElement();
    page.activeElement = link;
    await press(COMMAND_K);
    expect(focus()).toBe(link);
    // The mobile menu's button goes away with the menu.
    link.isConnected = false;
    page.headerButton = button;
    expect(focus()).toBe(button);
    // No header either: Base UI picks.
    page.headerButton = null;
    expect(focus()).toBe(true);
  });
});

describe("results", () => {
  it("lists every live page, program and date, then the actions", async () => {
    await visit();
    await press(COMMAND_K);
    // Neither /admin nor the class that is over.
    expect(groups()).toEqual([
      ["Páginas", "Quiénes somos", "Planeación estratégica"],
      ["Programas", "Green Belt"],
      ["Próximas fechas", "Green Belt"],
      ["Acciones", "Contactar", "Tema oscuro"],
    ]);
    expect(rows().map((row) => row.hint)).toContain("Del 12 al 16 de enero.");
  });

  it("filters in Spanish, without accents, the best match first", async () => {
    await visit();
    await press(COMMAND_K);
    expect(fetchIndex).toHaveBeenCalledExactlyOnceWith("/search/es.json");
    await enter("planeacion");
    expect(titles()).toEqual(["Planeación estratégica"]);
    // The program goes above the page that only mentions it.
    await enter("green belt");
    expect(groups()).toEqual([
      ["Programas", "Green Belt"],
      ["Próximas fechas", "Green Belt"],
      ["Páginas", "Quiénes somos"],
    ]);
    // An action answers to its own title.
    await enter("contac");
    expect(groups()).toEqual([["Acciones", "Contactar"]]);
  });

  it("filters in English on an English page", async () => {
    await visit("en");
    await press(COMMAND_K);
    expect(fetchIndex).toHaveBeenCalledExactlyOnceWith("/search/en.json");
    await enter("strategic");
    expect(groups()).toEqual([["Pages", "Strategic planning"]]);
    await enter("green belt");
    expect(groups()).toEqual([
      ["Programs", "Green Belt"],
      ["Upcoming dates", "Green Belt"],
      ["Pages", "About us"],
    ]);
    await enter("contact");
    expect(groups()).toEqual([["Actions", "Contact us"]]);
    // The Spanish title is not on this index.
    await enter("planeacion");
    expect(titles()).toEqual([]);
  });

  it.each<{ locale: Locale; message: string }>([
    { locale: "es", message: "No encontramos resultados." },
    { locale: "en", message: "No results found." },
  ])("says so in $locale when nothing matches", async ({ locale, message }) => {
    await visit(locale);
    await press(COMMAND_K);
    await enter("zzzz");
    expect(rows()).toEqual([]);
    expect(shown.empty).toBe(message);
  });

  it("a chosen row closes the palette and goes to its page", async () => {
    await visit();
    await press(COMMAND_K);
    await enter("planeacion");
    await choose("Planeación estratégica");
    expect(isOpen()).toBe(false);
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ href: PLANNING });
  });

  it("offers only a retry when the index fails, and loads it on that", async () => {
    fetchIndex.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await visit();
    await press(COMMAND_K);
    expect(groups()).toEqual([["Acciones", "Intentar de nuevo"]]);
    await choose("Intentar de nuevo");
    expect(fetchIndex).toHaveBeenCalledTimes(2);
    expect(titles()).toContain("Planeación estratégica");
    expect(titles()).not.toContain("Intentar de nuevo");
  });
});

describe("actions", () => {
  it("switches the theme, and offers the other one next time", async () => {
    await visit();
    await press(COMMAND_K);
    await choose("Tema oscuro");
    expect(page.classes).toContain("dark");
    expect(isOpen()).toBe(false);
    await press(COMMAND_K);
    await choose("Tema claro");
    expect(page.classes).not.toContain("dark");
  });

  it("copies the site's email and says so, still open", async () => {
    await visit("es", EMAIL);
    await press(COMMAND_K);
    await enter("copiar");
    expect(rows().map((row) => row.hint)).toEqual([EMAIL]);
    await choose("Copiar correo");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(EMAIL);
    expect(rows().map((row) => row.hint)).toEqual(["Correo copiado"]);
    expect(isOpen()).toBe(true);
  });
});
