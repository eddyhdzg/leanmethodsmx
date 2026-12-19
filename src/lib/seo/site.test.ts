import { describe, expect, it } from "vitest";
import { PRODUCTION_URL, parseBuildEnv, siteFor } from "@/lib/build-env";
import { whatsappHref } from "@/lib/contact";
import { agentBlock } from "./agent";
import {
  absoluteUrl,
  enabledLocales,
  localizedPath,
  markdownPath,
  ogImagePath,
  whatsappUrl,
} from "./site";

// The URLs every SEO surface builds on: head tags, JSON-LD, the sitemap,
// llms.txt and the `.md` twins. The unit project compiles Paraglide with
// FEATURE_EN off and defines __FEATURE_EN__ false (vitest.config.ts).

const preview = siteFor(parseBuildEnv({ PR_NUMBER: "7" }));
const PREVIEW_URL = "https://leanmethodsmx-pr-7.eddyhdzg.workers.dev";

describe("markdownPath", () => {
  it("adds .md to a page's path, and names the home pages' twins", () => {
    expect(markdownPath("/")).toBe("/index.md");
    expect(markdownPath("/contacto")).toBe("/contacto.md");
    expect(markdownPath("/entrenamiento/green-belt")).toBe(
      "/entrenamiento/green-belt.md"
    );
    expect(markdownPath("/en")).toBe("/en.md");
  });

  it("names the twins the agent instructions tell agents to fetch", () => {
    // agent.ts spells the home page's twin out for agents, in each language.
    expect(agentBlock("es", preview).instructions).toContain(markdownPath("/"));
    expect(agentBlock("en", preview).instructions).toContain(
      markdownPath("/en")
    );
  });
});

describe("ogImagePath", () => {
  it("puts each card under /og, the Spanish home's as index.png", () => {
    expect(ogImagePath("/")).toBe("/og/index.png");
    expect(ogImagePath("/contacto")).toBe("/og/contacto.png");
    expect(ogImagePath("/en")).toBe("/og/en.png");
  });
});

describe("absoluteUrl", () => {
  it("puts a path on the given site's origin, this build's by default", () => {
    expect(absoluteUrl("/contacto", preview)).toBe(`${PREVIEW_URL}/contacto`);
    expect(absoluteUrl("/", preview)).toBe(`${PREVIEW_URL}/`);
    expect(absoluteUrl("/llms.txt")).toBe(`${PRODUCTION_URL}/llms.txt`);
  });
});

describe("whatsappUrl", () => {
  it("keeps only the digits of a printed number", () => {
    expect(whatsappUrl("+52 (81) 1234-5678")).toBe(
      "https://wa.me/528112345678"
    );
  });

  it("links the same chat as the footer and the contact page", () => {
    // JSON-LD uses this; the visible links use contact.ts's whatsappHref.
    for (const phone of [
      "+52-81-1234-5678",
      "+52 55 1234 5678",
      "+1.555.0100",
    ]) {
      expect(whatsappUrl(phone), phone).toBe(whatsappHref(phone));
    }
  });
});

describe("locales while FEATURE_EN is off", () => {
  it("enables Spanish only", () => {
    expect(enabledLocales()).toEqual(["es"]);
  });

  it("never builds an English URL, even when asked for one", () => {
    for (const path of ["/", "/contacto", "/entrenamiento/green-belt"]) {
      expect(localizedPath(path, "es")).toBe(path);
      expect(localizedPath(path, "en")).toBe(path);
    }
  });

  it("keeps a content link's section anchor and drops a trailing slash", () => {
    expect(localizedPath("/quienes-somos#nuestras-raices", "es")).toBe(
      "/quienes-somos#nuestras-raices"
    );
    expect(localizedPath("/entrenamiento/", "es")).toBe("/entrenamiento");
  });
});
