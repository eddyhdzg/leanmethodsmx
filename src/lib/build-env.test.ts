import { describe, expect, it } from "vitest";
import {
  leadMailVars,
  PRODUCTION_URL,
  parseBuildEnv,
  siteFor,
  TURNSTILE_TEST_SITE_KEY,
  turnstileSiteKey,
  webAnalyticsToken,
} from "./build-env";

// Web Analytics' public beacon token (docs/sop/deploy.md).
const BEACON_TOKEN = "d689373c557c4fa1958f3eaddde29620";

// Example values only: the real contact lives in a repository variable.
const CONTACT = {
  email: "hola@example.com",
  telephone: "+1-555-0100",
  address: {
    streetAddress: "1 Example St",
    addressLocality: "Springfield",
    addressRegion: "IL",
    postalCode: "62701",
    addressCountry: "US",
  },
};

const KV_ID = "0123456789abcdef0123456789abcdef";

const INBOXES = {
  LEAD_RECIPIENT: "leads@example.com",
  LEAD_BCC: "backup@example.com",
  LEAD_TEST_RECIPIENT: "qa@example.com",
};

describe("parseBuildEnv", () => {
  it("leaves every optional feature off by default", () => {
    expect(parseBuildEnv({})).toEqual({
      FEATURE_EN: false,
      CF_SEND_EMAIL: false,
      VITE_TURNSTILE_SITE_KEY: null,
      PR_NUMBER: null,
      LEAD_RECIPIENT: null,
      LEAD_BCC: null,
      LEAD_TEST_RECIPIENT: null,
      PUBLIC_CONTACT: null,
      CF_WEB_ANALYTICS_TOKEN: null,
      ADMIN_CACHE_KV_ID: null,
    });
  });

  it("reads the flags and values CI sets", () => {
    expect(
      parseBuildEnv({
        FEATURE_EN: "true",
        CF_SEND_EMAIL: "1",
        VITE_TURNSTILE_SITE_KEY: " 0x4AAAAAAGX6EDQCuHjMIuyA ",
        PR_NUMBER: "12",
        ...INBOXES,
        PUBLIC_CONTACT: JSON.stringify(CONTACT),
        CF_WEB_ANALYTICS_TOKEN: BEACON_TOKEN,
        ADMIN_CACHE_KV_ID: KV_ID,
      })
    ).toEqual({
      FEATURE_EN: true,
      CF_SEND_EMAIL: true,
      VITE_TURNSTILE_SITE_KEY: "0x4AAAAAAGX6EDQCuHjMIuyA",
      PR_NUMBER: "12",
      ...INBOXES,
      PUBLIC_CONTACT: CONTACT,
      CF_WEB_ANALYTICS_TOKEN: BEACON_TOKEN,
      ADMIN_CACHE_KV_ID: KV_ID,
    });
  });

  it("treats the empty values an unset repository variable gives as off", () => {
    const env = parseBuildEnv({
      FEATURE_EN: "",
      CF_SEND_EMAIL: "",
      VITE_TURNSTILE_SITE_KEY: "",
      PR_NUMBER: "",
      LEAD_RECIPIENT: "",
    });
    expect(env.FEATURE_EN || env.CF_SEND_EMAIL).toBe(false);
    expect(env.VITE_TURNSTILE_SITE_KEY ?? env.PR_NUMBER).toBeNull();
    expect(env.LEAD_RECIPIENT).toBeNull();
  });

  it("fails on a value it does not know", () => {
    expect(() => parseBuildEnv({ FEATURE_EN: "yes" })).toThrow();
    expect(() => parseBuildEnv({ PR_NUMBER: "abc" })).toThrow();
    expect(() => parseBuildEnv({ LEAD_BCC: "not-an-address" })).toThrow();
    expect(() => parseBuildEnv({ PUBLIC_CONTACT: "{not json" })).toThrow();
    expect(() =>
      parseBuildEnv({
        PUBLIC_CONTACT: JSON.stringify({ ...CONTACT, telephone: "5550100" }),
      })
    ).toThrow();
    expect(() =>
      parseBuildEnv({ CF_WEB_ANALYTICS_TOKEN: "not-a-token" })
    ).toThrow();
    expect(() => parseBuildEnv({ ADMIN_CACHE_KV_ID: "admin-cache" })).toThrow();
  });
});

describe("siteFor", () => {
  it("serves production indexable at its workers.dev origin", () => {
    expect(siteFor(parseBuildEnv({}))).toEqual({
      url: PRODUCTION_URL,
      indexable: true,
    });
  });

  it("points a preview at its own host and keeps it out of search", () => {
    const env = parseBuildEnv({ PR_NUMBER: "12" });
    expect(siteFor(env)).toEqual({
      url: "https://leanmethodsmx-pr-12.eddyhdzg.workers.dev",
      indexable: false,
    });
  });
});

describe("turnstileSiteKey", () => {
  const REAL_KEY = "0x4AAAAAAGX6EDQCuHjMIuyA";

  it("ships production's real key, or none", () => {
    expect(
      turnstileSiteKey(parseBuildEnv({ VITE_TURNSTILE_SITE_KEY: REAL_KEY }))
    ).toBe(REAL_KEY);
    expect(turnstileSiteKey(parseBuildEnv({}))).toBeNull();
  });

  it("ships the always-pass test key on every preview, real key or not", () => {
    const env = parseBuildEnv({
      PR_NUMBER: "12",
      VITE_TURNSTILE_SITE_KEY: REAL_KEY,
    });
    expect(turnstileSiteKey(env)).toBe(TURNSTILE_TEST_SITE_KEY);
    expect(turnstileSiteKey(parseBuildEnv({ PR_NUMBER: "12" }))).toBe(
      "1x00000000000000000000AA"
    );
  });
});

describe("webAnalyticsToken", () => {
  it("puts the beacon in production builds", () => {
    const env = parseBuildEnv({ CF_WEB_ANALYTICS_TOKEN: BEACON_TOKEN });
    expect(webAnalyticsToken(env)).toBe(BEACON_TOKEN);
  });

  it("never puts it in a preview, whose visits are testing", () => {
    const env = parseBuildEnv({
      CF_WEB_ANALYTICS_TOKEN: BEACON_TOKEN,
      PR_NUMBER: "12",
    });
    expect(webAnalyticsToken(env)).toBeNull();
  });
});

const NAMES_TELEPHONE = /telephone/u;
const NOT_JSON = /must be JSON/u;

describe("PUBLIC_CONTACT", () => {
  const contact = {
    email: "contacto@example.com",
    telephone: "+52-81-0000-0000",
    address: {
      streetAddress: "Calle Ejemplo 100",
      addressLocality: "Monterrey",
      addressRegion: "Nuevo León",
      postalCode: "64000",
      addressCountry: "MX",
    },
  };

  it("parses the contact block", () => {
    const env = parseBuildEnv({ PUBLIC_CONTACT: JSON.stringify(contact) });
    expect(env.PUBLIC_CONTACT).toEqual(contact);
  });

  it("names what is wrong with it", () => {
    const broken = { ...contact, telephone: "81 0000 0000" };
    expect(() =>
      parseBuildEnv({ PUBLIC_CONTACT: JSON.stringify(broken) })
    ).toThrow(NAMES_TELEPHONE);
    expect(() => parseBuildEnv({ PUBLIC_CONTACT: "{oops" })).toThrow(NOT_JSON);
  });
});

describe("leadMailVars", () => {
  const env = parseBuildEnv(INBOXES);

  it("gives production the real inboxes and no test inbox", () => {
    expect(leadMailVars(env, false)).toEqual({
      LEAD_RECIPIENT: "leads@example.com",
      LEAD_BCC: "backup@example.com",
      LEAD_TEST_RECIPIENT: null,
    });
  });

  it("never gives a preview the real inboxes", () => {
    expect(leadMailVars(env, true)).toEqual({
      LEAD_RECIPIENT: null,
      LEAD_BCC: null,
      LEAD_TEST_RECIPIENT: "qa@example.com",
    });
  });

  it("gives a preview nothing when no test inbox is set", () => {
    const real = parseBuildEnv({
      LEAD_RECIPIENT: INBOXES.LEAD_RECIPIENT,
      LEAD_BCC: INBOXES.LEAD_BCC,
    });
    expect(Object.values(leadMailVars(real, true))).toEqual([null, null, null]);
  });
});
