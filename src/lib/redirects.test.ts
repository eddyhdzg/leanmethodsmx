import { describe, expect, it } from "vitest";
import { ENGLISH_PATHS } from "@/i18n/url-patterns";
import { oldUrls, redirectTarget, workerFirstPaths } from "./redirects";

const at = (path: string) => new URL(path, "https://example.com");

describe("old WordPress URLs", () => {
  it("each go to a page that exists, in one hop", () => {
    const pages = new Set([...Object.keys(ENGLISH_PATHS), "/sitemap.xml"]);
    for (const [from, to] of oldUrls()) {
      expect(redirectTarget(at(from)), from).toBe(to);
      expect(pages.has(to.split("#")[0] ?? ""), to).toBe(true);
      expect(redirectTarget(at(to)), `${to} redirects again`).toBeNull();
    }
  });

  it("cover the 23 old pages with and without their slash", () => {
    expect(oldUrls().length).toBeGreaterThanOrEqual(23 * 2);
    expect(redirectTarget(at("/que-programa-elegir/upgrade/"))).toBe(
      "/entrenamiento/upgrade-black-belt"
    );
    expect(redirectTarget(at("/mensaje-del-director/"))).toBe(
      "/quienes-somos#mensaje-del-director"
    );
    expect(redirectTarget(at("/wp-admin/post.php"))).toBe("/");
  });

  it("leave every new page, the home page and the API alone", () => {
    for (const path of [
      ...Object.keys(ENGLISH_PATHS),
      "/?utm_source=x",
      "/api/health",
      "/en/training",
      "/no-existe",
    ]) {
      expect(redirectTarget(at(path)), path).toBeNull();
    }
  });

  it("send at most 100 paths to the Worker first", () => {
    const paths = workerFirstPaths();
    expect(paths.length).toBeLessThanOrEqual(100);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain("/");
  });
});
