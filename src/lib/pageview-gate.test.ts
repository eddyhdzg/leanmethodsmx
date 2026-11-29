import { describe, expect, it } from "vitest";
import {
  isBot,
  pageviewLocale,
  pageviewPath,
  readCookie,
  referrerHost,
  visitorId,
} from "./pageview-gate";

const CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("isBot", () => {
  it("lets a browser through", () => {
    expect(isBot(CHROME)).toBe(false);
  });

  it("drops crawlers, tools, Lighthouse, our smoke and a missing agent", () => {
    for (const agent of [
      "Googlebot/2.1 (+http://www.google.com/bot.html)",
      "curl/8.7.1",
      "python-requests/2.32",
      `${CHROME} Chrome-Lighthouse`,
      "leanmethodsmx-smoke",
      "",
      null,
    ]) {
      expect(isBot(agent), String(agent)).toBe(true);
    }
  });
});

describe("pageviewPath", () => {
  it("keeps the path and drops the query and hash", () => {
    expect(pageviewPath("/entrenamiento/green-belt?utm=x#fechas")).toBe(
      "/entrenamiento/green-belt"
    );
    expect(pageviewPath("/")).toBe("/");
  });

  it("never counts /admin, in either locale", () => {
    for (const path of ["/admin", "/admin/", "/admin/entrar", "/en/admin"]) {
      expect(pageviewPath(path), path).toBeNull();
    }
    expect(pageviewPath("/administracion")).toBe("/administracion");
  });

  it("refuses what is not a site path", () => {
    for (const path of ["", "https://evil.test/", "//evil.test", 42, null]) {
      expect(pageviewPath(path), String(path)).toBeNull();
    }
  });

  it("caps the length", () => {
    expect(pageviewPath(`/${"a".repeat(600)}`)?.length).toBe(512);
  });
});

describe("pageviewLocale", () => {
  it("reads the locale off the path", () => {
    expect(pageviewLocale("/en")).toBe("en");
    expect(pageviewLocale("/en/training")).toBe("en");
    expect(pageviewLocale("/entrenamiento")).toBe("es");
    expect(pageviewLocale("/")).toBe("es");
  });
});

describe("referrerHost", () => {
  const own = "leanmethodsmx.eddyhdzg.workers.dev";

  it("keeps another site's host, without www", () => {
    expect(referrerHost("https://www.google.com/search?q=lean", own)).toBe(
      "google.com"
    );
  });

  it("drops our own host, nothing, and garbage", () => {
    expect(referrerHost(`https://${own}/contacto`, own)).toBeNull();
    expect(referrerHost("", own)).toBeNull();
    expect(referrerHost("not a url", own)).toBeNull();
    expect(referrerHost(undefined, own)).toBeNull();
  });
});

describe("cookies", () => {
  it("reads one cookie out of a header", () => {
    const header = "a=1; pv_vid=0b8c-41aa-9d2e; pv_owner=1";
    expect(readCookie(header, "pv_owner")).toBe("1");
    expect(readCookie(header, "missing")).toBeNull();
    expect(readCookie(null, "pv_owner")).toBeNull();
  });

  it("trusts only a visitor id shaped like the ones we mint", () => {
    expect(visitorId("pv_vid=3f1c2b9e-1d2a-4c7e-9a8b-5e6f7a8b9c0d")).toBe(
      "3f1c2b9e-1d2a-4c7e-9a8b-5e6f7a8b9c0d"
    );
    expect(visitorId("pv_vid=short")).toBeNull();
    expect(visitorId("pv_vid=<script>alert(1)</script>")).toBeNull();
    expect(visitorId("other=3f1c2b9e-1d2a-4c7e")).toBeNull();
  });
});
