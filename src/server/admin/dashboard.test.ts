import { env as workerEnv } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import sources from "../../../content/sources.json";
import {
  ADMIN,
  authEnv,
  browserHeaders,
  signIn,
} from "../../../test/auth-helpers";
import { parseServerEnv } from "../env";
import { contentLinks, linksFrom } from "./content-sources";
import { adminCounts, adminOverview, adminTraffic } from "./dashboard";
import { countLeads, recentLeads } from "./leads";
import { pageviewCounts } from "./pageview-stats";
import { AdminForbiddenError } from "./require-admin";

const NOW = new Date("2026-11-29T05:30:00.000Z");

const view = (id: string, ts: string, visitor: string, owner = 0) =>
  workerEnv.DB.prepare(
    "INSERT INTO pageviews (id, ts, path, locale, visitor, is_owner) VALUES (?, ?, '/', 'es', ?, ?)"
  ).bind(id, ts, visitor, owner);

beforeEach(async () => {
  await workerEnv.DB.exec("DELETE FROM pageviews");
  await workerEnv.DB.exec("DELETE FROM leads");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("every admin read checks the session first", () => {
  it("refuses the cards, the traffic and the overview without an admin session", async () => {
    const { env } = authEnv();
    await expect(
      adminCounts(env, new Headers(), "7d", NOW)
    ).rejects.toBeInstanceOf(AdminForbiddenError);
    await expect(
      adminTraffic(env, new Headers(), "7d", NOW)
    ).rejects.toBeInstanceOf(AdminForbiddenError);
    await expect(adminOverview(env, new Headers())).rejects.toBeInstanceOf(
      AdminForbiddenError
    );
  });

  it("answers an admin, with null where a source is missing", async () => {
    const { env, sent } = authEnv();
    const headers = browserHeaders(await signIn(env, sent, ADMIN));
    expect(await adminCounts(env, headers, "7d", NOW)).toEqual({
      range: "7d",
      views: 0,
      visitors: 0,
      leads: 0,
    });
    // No CF_ANALYTICS_API_TOKEN here.
    expect(await adminTraffic(env, headers, "7d", NOW)).toEqual({
      status: "not-configured",
    });
    const overview = await adminOverview(env, headers);
    expect(overview.leads).toEqual([]);
  });
});

describe("the cards", () => {
  it("come from D1 alone, and answer while Cloudflare never does", async () => {
    const { env, sent } = authEnv({
      CF_ANALYTICS_API_TOKEN: "analytics-token",
    });
    const headers = browserHeaders(await signIn(env, sent, ADMIN));
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValue(new Promise<Response>(() => undefined));
    await workerEnv.DB.batch([
      view("a", "2026-11-28T10:00:00.000Z", "v1"),
      view("b", "2026-11-28T11:00:00.000Z", "v1"),
      view("c", "2026-11-28T12:00:00.000Z", "v2"),
    ]);
    expect(await adminCounts(env, headers, "7d", NOW)).toEqual({
      range: "7d",
      views: 3,
      visitors: 2,
      leads: 0,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("pageviewCounts", () => {
  it("counts views and distinct visitors in the window, without owners", async () => {
    await workerEnv.DB.batch([
      view("a", "2026-11-28T10:00:00.000Z", "v1"),
      view("b", "2026-11-28T11:00:00.000Z", "v1"),
      view("c", "2026-11-28T12:00:00.000Z", "v2"),
      view("d", "2026-11-28T13:00:00.000Z", "owner", 1),
      // Before the window.
      view("e", "2026-11-01T00:00:00.000Z", "v3"),
    ]);
    expect(
      await pageviewCounts(workerEnv.DB, "2026-11-22T05:30:00.000Z")
    ).toEqual({ views: 3, visitors: 2 });
  });
});

describe("leads", () => {
  beforeEach(async () => {
    // Brief 04's table, as its migration ships it.
    const insert = workerEnv.DB.prepare(
      "INSERT INTO leads (id, ts, name, email, program, page, locale, deploy_env, notified) VALUES (?, ?, ?, ?, ?, '/contacto', 'es', ?, ?)"
    );
    await workerEnv.DB.batch([
      insert.bind(
        "1",
        "2026-11-20T10:00:00.000Z",
        "Ana",
        "ana@example.com",
        "green-belt",
        "production",
        1
      ),
      insert.bind(
        "2",
        "2026-11-28T10:00:00.000Z",
        "Luis",
        "luis@example.com",
        "otro",
        "production",
        0
      ),
      // A PR preview's test lead: never shown, never counted.
      insert.bind(
        "3",
        "2026-11-28T11:00:00.000Z",
        "QA",
        "qa@example.com",
        "otro",
        "preview",
        0
      ),
    ]);
  });

  it("lists the latest first, with whether the alert went out", async () => {
    expect(await recentLeads(workerEnv.DB)).toEqual([
      {
        id: "2",
        ts: "2026-11-28T10:00:00.000Z",
        name: "Luis",
        email: "luis@example.com",
        program: "otro",
        notified: false,
      },
      {
        id: "1",
        ts: "2026-11-20T10:00:00.000Z",
        name: "Ana",
        email: "ana@example.com",
        program: "green-belt",
        notified: true,
      },
    ]);
  });

  it("counts the production leads in a window", async () => {
    expect(await countLeads(workerEnv.DB, "2026-11-22T05:30:00.000Z")).toBe(1);
  });

  it("reads as unavailable, not as an error, when D1 cannot answer", async () => {
    const broken = parseServerEnv({
      ...parseServerEnv(workerEnv),
      DB: {
        prepare() {
          throw new Error("D1 is down");
        },
      },
    }).DB;
    expect(await recentLeads(broken)).toBeNull();
    expect(await countLeads(broken, "2026-11-22T05:30:00.000Z")).toBeNull();
  });
});

describe("linksFrom", () => {
  it("hides the card until content/sources.json exists", () => {
    expect(linksFrom(undefined)).toBeNull();
  });

  it("links the Sheet, each Doc in file order (null until it exists), and the sync runs", () => {
    expect(
      linksFrom({
        sheetId: "1Wpr39yhc8BtLfvtxft3DtxuY0DjeXnVKuYo_HB6Rw8M",
        docs: { inicio: "doc-home-000000000000000000", consultoria: null },
      })
    ).toEqual({
      sheet:
        "https://docs.google.com/spreadsheets/d/1Wpr39yhc8BtLfvtxft3DtxuY0DjeXnVKuYo_HB6Rw8M/edit",
      docs: [
        {
          page: "inicio",
          url: "https://docs.google.com/document/d/doc-home-000000000000000000/edit",
        },
        { page: "consultoria", url: null },
      ],
      sync: "https://github.com/eddyhdzg/leanmethodsmx/actions/workflows/sync-content.yml",
    });
  });

  it("hides the card when the file is not the expected shape", () => {
    expect(linksFrom({ sheet: "no-id-field" })).toBeNull();
  });
});

describe("contentLinks", () => {
  // Read here as a plain import, so a glob that stops finding the file (and
  // hides the card) fails this test.
  it("lists every page's Doc and the Sheet from the committed content/sources.json", () => {
    const links = contentLinks();
    expect(links?.docs.map((doc) => doc.page)).toEqual(
      Object.keys(sources.docs)
    );
    // One per page (15 today): load.ts requires a docs key for each.
    expect(links?.docs).toHaveLength(sources.pages.length);
    expect(links?.sheet).toBe(
      `https://docs.google.com/spreadsheets/d/${sources.sheetId}/edit`
    );
  });
});
