import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/paraglide/runtime.js";
import {
  deLocalizeUrl,
  locales,
  localizeHref,
  localizeUrl,
  overwriteGetLocale,
} from "@/paraglide/runtime.js";
import { draw } from "../../../test/stub-page";
import { LanguageSwitch } from "./language-switch";
import { Logo, LogoCopy } from "./logo";
import { ThemeToggle } from "./theme-toggle";

/** A click on `target`, as React hears it: at the page's root. */
async function click(page: HTMLElement, target: HTMLElement | null) {
  const event = new Event("click");
  Object.defineProperty(event, "target", { value: target });
  await act(() => {
    page.dispatchEvent(event);
  });
}

describe("Logo and LogoCopy", () => {
  it.each([
    { Lockup: Logo, name: "Logo" },
    { Lockup: LogoCopy, name: "LogoCopy" },
  ])("$name is an image named after the company", async ({ Lockup }) => {
    const page = await draw(<Lockup className="w-36" />);
    const image = page.querySelector("svg");
    expect(image?.getAttribute("role")).toBe("img");
    expect(image?.querySelector("title")?.textContent).toBe(
      "Lean Methods México"
    );
    expect(image?.getAttribute("class")).toBe("text-wordmark w-36");
  });

  it("draws the paths once: the copy reuses the whole artwork", async () => {
    const page = await draw(
      <>
        <Logo />
        <LogoCopy />
      </>
    );
    const [logo, copy] = page.querySelectorAll("svg");
    const artwork = logo?.querySelector("g");
    const id = artwork?.getAttribute("id");
    expect(id).toBeTruthy();
    expect(copy?.querySelector("use")?.getAttribute("href")).toBe(`#${id}`);
    // No path outside the group, which the copy would miss, and none twice.
    const paths = page.querySelectorAll("path");
    expect(paths.length).toBeGreaterThan(0);
    expect(artwork?.querySelectorAll("path")).toHaveLength(paths.length);
  });
});

describe("LanguageSwitch", () => {
  const PAGE = "/entrenamiento/green-belt";

  /** The switch on PAGE, whose URL is localized as router.tsx does it. */
  async function drawSwitch(locale: Locale, withLabel: boolean) {
    // Before the router, which localizes the page's own URL as it loads.
    overwriteGetLocale(() => locale);
    const router = createRouter({
      history: createMemoryHistory({ initialEntries: [localizeHref(PAGE)] }),
      rewrite: {
        input: ({ url }) => deLocalizeUrl(url),
        output: ({ url }) => localizeUrl(url),
      },
      routeTree: createRootRoute({
        component: () => <LanguageSwitch withLabel={withLabel} />,
      }),
    });
    await router.load();
    return await draw(<RouterProvider router={router} />, locale);
  }

  it.each([
    { label: "EN", name: "EN, English, coming soon", withLabel: false },
    { label: "English", name: "English, coming soon", withLabel: true },
  ])(
    'with English off, is an inert button showing "$label"',
    async ({ label, name, withLabel }) => {
      const page = await drawSwitch("es", withLabel);
      const button = page.querySelector("button");
      expect(button?.textContent).toBe(label);
      expect(button?.getAttribute("aria-label")).toBe(name);
      expect(button?.getAttribute("lang")).toBe("en");
      // Off to assistive tech, and still in the tab order.
      expect(button?.getAttribute("aria-disabled")).toBe("true");
      expect(button?.getAttribute("disabled")).toBeNull();
      expect(page.querySelector("a")).toBeNull();
    }
  );

  describe("with English on", () => {
    const OTHER = {
      es: {
        href: "/en/training/green-belt",
        label: "English",
        locale: "en",
        name: "EN, English",
        short: "EN",
      },
      en: {
        href: PAGE,
        label: "Español",
        locale: "es",
        name: "ES, Español",
        short: "ES",
      },
    } satisfies Record<Locale, Record<string, string>>;

    beforeEach(() => {
      vi.stubGlobal("__FEATURE_EN__", true);
    });

    describe.each(locales)("on a page in %s", (locale) => {
      const other = OTHER[locale];

      it.each([
        { label: other.short, name: other.name, withLabel: false },
        // Its words are its name.
        { label: other.label, name: null, withLabel: true },
      ])(
        'links "$label" to the same page in the other language',
        async ({ label, name, withLabel }) => {
          const page = await drawSwitch(locale, withLabel);
          const link = page.querySelector("a");
          expect(link?.textContent).toBe(label);
          expect(link?.getAttribute("aria-label")).toBe(name);
          expect(link?.getAttribute("href")).toBe(other.href);
          expect(link?.getAttribute("hrefLang")).toBe(other.locale);
          expect(link?.getAttribute("lang")).toBe(other.locale);
          expect(page.querySelector("button")).toBeNull();
        }
      );
    });

    it.each([
      { hash: "#temario", where: "the section in view" },
      { hash: "", where: "the top of the page" },
    ])("a click takes $where along", async ({ hash }) => {
      const page = await drawSwitch("es", false);
      const link = page.querySelector("a");
      location.hash = hash;
      await click(page, link);
      expect(link?.hash).toBe(hash);
    });
  });
});

describe("ThemeToggle", () => {
  const LABEL = {
    es: "Tema oscuro",
    en: "Dark theme",
  } satisfies Record<Locale, string>;

  const pressed = (page: HTMLElement) =>
    [...page.querySelectorAll("button")].map((button) =>
      button.getAttribute("aria-pressed")
    );

  it.each(locales)(
    "is named in %s, on screen only where it is labeled",
    async (locale) => {
      const page = await draw(
        <>
          <ThemeToggle />
          <ThemeToggle withLabel />
        </>,
        locale
      );
      const labels = [...page.querySelectorAll("button")].map((button) => {
        const label = button.querySelector("span");
        return [button.textContent, label?.getAttribute("class")];
      });
      expect(labels).toEqual([
        [LABEL[locale], "sr-only"],
        [LABEL[locale], ""],
      ]);
    }
  );

  it("hides its two icons from assistive tech", async () => {
    const page = await draw(<ThemeToggle />);
    const icons = [...page.querySelectorAll("svg")];
    expect(icons.map((icon) => icon.getAttribute("aria-hidden"))).toEqual([
      "true",
      "true",
    ]);
  });

  it("starts pressed on a page that loads dark", async () => {
    await draw(null);
    document.documentElement.classList.toggle("dark", true);
    const page = await draw(<ThemeToggle />);
    expect(pressed(page)).toEqual(["true"]);
  });

  it("switches the theme, stores it, and tells the page's other toggle", async () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      removeItem: (key: string) => stored.delete(key),
      setItem: (key: string, value: string) => stored.set(key, value),
    });
    // The header's, and the mobile menu's.
    const page = await draw(
      <>
        <ThemeToggle />
        <ThemeToggle withLabel />
      </>
    );
    const html = document.documentElement.classList;
    expect(pressed(page)).toEqual(["false", "false"]);

    await click(page, page.querySelector("button"));
    expect(html.contains("dark")).toBe(true);
    expect(pressed(page)).toEqual(["true", "true"]);
    expect(stored.get("theme")).toBe("dark");

    await click(page, page.querySelector("button"));
    expect(html.contains("dark")).toBe(false);
    expect(pressed(page)).toEqual(["false", "false"]);
    expect(stored.has("theme")).toBe(false);
  });
});
