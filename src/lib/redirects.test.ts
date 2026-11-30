import { describe, expect, it } from "vitest";
import { ENGLISH_PATHS } from "@/i18n/url-patterns";
import { OLD_SITEMAP, OLD_URLS } from "../../test/old-wordpress-urls";
import { oldUrls, redirectTarget, workerFirstPaths } from "./redirects";

const at = (path: string) => new URL(path, "https://example.com");

// Below /wp-admin/ is one prefix rule (`/wp-admin/*`), not list entries.
const BELOW_WP_ADMIN = /^\/wp-admin\/./u;

describe("old WordPress URLs", () => {
  it("each go to a page that exists, in one hop", () => {
    const pages = new Set([...Object.keys(ENGLISH_PATHS), "/sitemap.xml"]);
    for (const [from, to] of oldUrls()) {
      expect(redirectTarget(at(from)), from).toBe(to);
      expect(pages.has(to.split("#")[0] ?? ""), to).toBe(true);
      expect(redirectTarget(at(to)), `${to} redirects again`).toBeNull();
    }
  });

  it("number 24 in the old sitemap, each listed with its slash", () => {
    const locs = Object.keys(OLD_SITEMAP);
    expect(locs).toHaveLength(24);
    expect(locs.filter((loc) => !loc.endsWith("/"))).toEqual([]);
  });

  it("go where the hand-written table says, with or without their slash", () => {
    // `null`: the page itself, which redirects nowhere.
    expect(OLD_URLS.map(([from]) => [from, redirectTarget(at(from))])).toEqual(
      OLD_URLS
    );
  });

  it("are in oldUrls() with the table's page, except those below /wp-admin/", () => {
    const listed = new Map(oldUrls());
    const exact = OLD_URLS.filter(([from]) => !BELOW_WP_ADMIN.test(from));
    // A page at its own path (`null`) is in no redirect list.
    expect(exact.map(([from]) => [from, listed.get(from) ?? null])).toEqual(
      exact
    );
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
