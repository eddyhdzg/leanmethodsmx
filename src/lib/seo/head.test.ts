import { describe, expect, it } from "vitest";
import { PRODUCTION_URL, parseBuildEnv, siteFor } from "@/lib/build-env";
import { jsonLdScript, pageHead, siteHead } from "./head";

const production = siteFor(parseBuildEnv({}));
const preview = siteFor(parseBuildEnv({ PR_NUMBER: "7" }));

const meta = (head: ReturnType<typeof pageHead>, key: string) =>
  head.meta.find((tag) => tag.name === key || tag.property === key);

describe("pageHead", () => {
  const home = pageHead(
    {
      path: "/",
      locale: "es",
      title: "Lean Methods México",
      description: "Inicio.",
    },
    production
  );
  const page = pageHead(
    {
      path: "/entrenamiento/green-belt",
      locale: "es",
      title: "Green Belt",
      description: "Certificación Green Belt.",
      trail: [{ name: "Entrenamiento", path: "/entrenamiento" }],
    },
    production
  );

  it("titles pages after the site, home without repeating it", () => {
    expect(home.meta[0]).toEqual({ title: "Lean Methods México" });
    expect(page.meta[0]).toEqual({ title: "Green Belt | Lean Methods México" });
  });

  it("links one canonical, the hreflang set and the Markdown twin", () => {
    const url = `${PRODUCTION_URL}/entrenamiento/green-belt`;
    expect(page.links.filter((link) => link.rel === "canonical")).toEqual([
      { rel: "canonical", href: url },
    ]);
    expect(page.links).toContainEqual({
      rel: "alternate",
      hreflang: "es-MX",
      href: url,
    });
    expect(page.links).toContainEqual({
      rel: "alternate",
      hreflang: "x-default",
      href: url,
    });
    expect(
      page.links.some((link) => "hreflang" in link && link.hreflang === "en")
    ).toBe(false);
    expect(home.links).toContainEqual({
      rel: "alternate",
      type: "text/markdown",
      href: `${PRODUCTION_URL}/index.md`,
    });
  });

  it("shares the page with a 1200x630 card on its own host", () => {
    expect(meta(page, "og:url")?.content).toBe(
      `${PRODUCTION_URL}/entrenamiento/green-belt`
    );
    expect(meta(page, "og:image")?.content).toBe(
      `${PRODUCTION_URL}/og/entrenamiento/green-belt.png`
    );
    expect(meta(home, "og:image")?.content).toBe(
      `${PRODUCTION_URL}/og/index.png`
    );
    expect(meta(page, "twitter:image")?.content).toBe(
      meta(page, "og:image")?.content
    );
    expect(meta(page, "twitter:card")?.content).toBe("summary_large_image");
    const onPreview = pageHead(
      { path: "/", locale: "es", title: "x", description: "y" },
      preview
    );
    expect(meta(onPreview, "og:image")?.content).toBe(
      "https://leanmethodsmx-pr-7.eddyhdzg.workers.dev/og/index.png"
    );
  });

  it("adds a BreadcrumbList on every page but home", () => {
    expect(home.scripts).toEqual([]);
    const [crumbs] = page.scripts;
    expect(crumbs?.type).toBe("application/ld+json");
    expect(crumbs?.children).toContain('"BreadcrumbList"');
    expect(crumbs?.children).toContain(
      `"item":"${PRODUCTION_URL}/entrenamiento"`
    );
  });
});

describe("siteHead", () => {
  it("asks crawlers to skip previews only", () => {
    expect(siteHead(preview).meta).toEqual([
      { name: "robots", content: "noindex" },
    ]);
    expect(siteHead(production).meta).toEqual([]);
  });

  it("describes the organization on every page, unable to close its tag", () => {
    const [org] = siteHead(production).scripts;
    expect(org?.children).toContain('"Organization"');
    expect(jsonLdScript({ name: "</script><b>&" }).children).toBe(
      '{"name":"\\u003c/script\\u003e\\u003cb\\u003e\\u0026"}'
    );
  });
});
