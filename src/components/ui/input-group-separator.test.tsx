import { SearchIcon } from "lucide-react";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { draw } from "../../../test/stub-page";
import { InputGroup, InputGroupAddon } from "./input-group";
import { Separator } from "./separator";

const classes = (node: Element | null | undefined) =>
  node?.getAttribute("class")?.split(" ") ?? [];

describe("InputGroup", () => {
  it("is a group with the caller's classes and props beside its own", async () => {
    const page = await draw(
      <InputGroup aria-label="Buscar" className="bg-muted" id="busca">
        <input />
      </InputGroup>
    );
    const group = page.querySelector("div");
    expect(group?.getAttribute("role")).toBe("group");
    expect(group?.getAttribute("data-slot")).toBe("input-group");
    expect(group?.getAttribute("aria-label")).toBe("Buscar");
    expect(group?.getAttribute("id")).toBe("busca");
    expect(classes(group)).toEqual(
      expect.arrayContaining(["flex", "w-full", "bg-muted"])
    );
    expect(group?.querySelectorAll("input")).toHaveLength(1);
  });
});

describe("InputGroupAddon", () => {
  it.each([
    {
      given: "no align",
      addon: <InputGroupAddon />,
      align: "inline-start",
      order: "order-first",
    },
    {
      given: "inline-end",
      addon: <InputGroupAddon align="inline-end" />,
      align: "inline-end",
      order: "order-last",
    },
    {
      given: "block-start",
      addon: <InputGroupAddon align="block-start" />,
      align: "block-start",
      order: "order-first",
    },
    {
      given: "block-end",
      addon: <InputGroupAddon align="block-end" />,
      align: "block-end",
      order: "order-last",
    },
  ])("given $given, is a group at $align", async ({ addon, align, order }) => {
    const page = await draw(addon);
    const box = page.querySelector("div");
    expect(box?.getAttribute("role")).toBe("group");
    expect(box?.getAttribute("data-slot")).toBe("input-group-addon");
    expect(box?.getAttribute("data-align")).toBe(align);
    expect(classes(box)).toContain(order);
  });

  it.each([
    { hit: "the addon", does: "focuses", tag: "div", times: 1 },
    { hit: "its icon", does: "focuses", tag: "svg", times: 1 },
    { hit: "a button in it", does: "does not focus", tag: "button", times: 0 },
    { hit: "the button's words", does: "does not focus", tag: "b", times: 0 },
  ])("a click on $hit $does the group's input", async ({ tag, times }) => {
    const page = await draw(
      <InputGroup>
        <input />
        <InputGroupAddon>
          <SearchIcon />
          <button type="button">
            <b>Borrar</b>
          </button>
        </InputGroupAddon>
      </InputGroup>
    );
    const group = page.querySelector("div");
    const target = group?.querySelector(tag);
    expect(target?.nodeName).toBe(tag);
    // As React hears it: at the page's root.
    const click = new Event("click");
    Object.defineProperty(click, "target", { value: target });
    await act(() => {
      page.dispatchEvent(click);
    });
    const input = group?.querySelector("input");
    expect(input?.focus).toHaveBeenCalledTimes(times);
  });
});

describe("Separator", () => {
  it.each([
    {
      given: "no orientation",
      separator: <Separator />,
      orientation: "horizontal",
    },
    {
      given: "vertical",
      separator: <Separator orientation="vertical" />,
      orientation: "vertical",
    },
  ])(
    "given $given, is a $orientation separator",
    async ({ orientation, separator }) => {
      const page = await draw(separator);
      const line = page.querySelector("div");
      expect(line?.getAttribute("role")).toBe("separator");
      expect(line?.getAttribute("data-slot")).toBe("separator");
      expect(line?.getAttribute("aria-orientation")).toBe(orientation);
      // What app.css's data-horizontal and data-vertical variants match.
      expect(line?.getAttribute("data-orientation")).toBe(orientation);
    }
  );

  it("lets the caller's classes replace its own", async () => {
    const page = await draw(<Separator className="bg-muted" />);
    const line = classes(page.querySelector("div"));
    expect(line).toEqual(expect.arrayContaining(["shrink-0", "bg-muted"]));
    expect(line).not.toContain("bg-border");
  });
});
