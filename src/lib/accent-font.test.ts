import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { ACCENT_FONT_PENDING, ACCENT_FONT_SCRIPT } from "./accent-font";

/** The rule app.css applies while the class is on <html>. */
const PENDING_RULE = new RegExp(
  `\\.${ACCENT_FONT_PENDING} \\.font-display \\{\\s*font-family:(?<stack>[^;]+);`,
  "u"
);

const NEWSREADER = /newsreader/iu;

/** Runs the script against a stand-in page and returns its moving parts. */
function runScript() {
  const classes = new Set<string>();
  const queued: { frame: (() => void)[]; load: (() => void)[] } = {
    frame: [],
    load: [],
  };
  const tasks: (() => void)[] = [];
  runInNewContext(ACCENT_FONT_SCRIPT, {
    document: {
      documentElement: {
        classList: {
          add: (name: string) => classes.add(name),
          remove: (name: string) => classes.delete(name),
        },
      },
    },
    addEventListener: (type: string, listener: () => void) => {
      if (type === "load") {
        queued.load.push(listener);
      }
    },
    requestAnimationFrame: (callback: () => void) => {
      queued.frame.push(callback);
    },
    setTimeout: (callback: () => void) => {
      tasks.push(callback);
    },
  });
  const flush = (list: (() => void)[]) => {
    for (const run of list.splice(0)) {
      run();
    }
  };
  return {
    classes,
    load: () => flush(queued.load),
    frame: () => flush(queued.frame),
    task: () => flush(tasks),
  };
}

describe("ACCENT_FONT_SCRIPT", () => {
  it("stays a tiny inline script", () => {
    expect(new TextEncoder().encode(ACCENT_FONT_SCRIPT).length).toBeLessThan(
      300
    );
  });

  it("holds the accent font back from the start, and leaves no global", () => {
    const page = runScript();
    expect([...page.classes]).toEqual([ACCENT_FONT_PENDING]);
    expect(ACCENT_FONT_SCRIPT.startsWith("{let ")).toBe(true);
  });

  it("lets it load only two frames after `load`", () => {
    const page = runScript();
    page.load();
    expect(page.classes.has(ACCENT_FONT_PENDING)).toBe(true);
    page.frame();
    page.task();
    expect(page.classes.has(ACCENT_FONT_PENDING)).toBe(true);
    page.frame();
    expect(page.classes.has(ACCENT_FONT_PENDING)).toBe(true);
    page.task();
    expect(page.classes.has(ACCENT_FONT_PENDING)).toBe(false);
  });
});

describe("app.css while the accent font is pending", () => {
  const css = readFileSync("src/styles/app.css", "utf8");
  const stack = PENDING_RULE.exec(css)?.groups?.stack ?? "";

  it("draws the accent italic in its metric-matched fallbacks only", () => {
    expect(stack).toContain('"Newsreader Fallback"');
    expect(stack).toContain('"Newsreader Fallback Android"');
    // No "Newsreader" face of its own: the browser must not fetch it yet.
    expect(stack.replaceAll(/"Newsreader Fallback[^"]*"/gu, "")).not.toContain(
      "Newsreader"
    );
  });

  it("never preloads the accent font", () => {
    const root = readFileSync("src/routes/__root.tsx", "utf8");
    expect(root).not.toMatch(NEWSREADER);
  });
});
