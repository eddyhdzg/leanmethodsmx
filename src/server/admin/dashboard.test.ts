import { env as workerEnv } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ADMIN,
  authEnv,
  browserHeaders,
  signIn,
} from "../../../test/auth-helpers";
import { parseServerEnv } from "../env";
import { linksFrom } from "./content-sources";
import { adminOverview, adminStats } from "./dashboard";
import { countLeads, recentLeads } from "./leads";
import { uniqueVisitors } from "./pageview-stats";
import { AdminForbiddenError } from "./require-admin";

const NOW = new Date("2026-11-29T05:30:00.000Z");

beforeEach(async () => {
  await workerEnv.DB.exec("DELETE FROM pageviews");
  await workerEnv.DB.exec("DELETE FROM leads");
});

describe("every admin read checks the session first", () => {
  it("refuses stats and the overview without an admin session", async () => {
    const { env } = authEnv();
    await expect(
      adminStats(env, new Headers(), "7d", NOW)
    ).rejects.toBeInstanceOf(AdminForbiddenError);
    await expect(adminOverview(env, new Headers())).rejects.toBeInstanceOf(
      AdminForbiddenError
    );
  });

  it("answers an admin, with null where a source is missing", async () => {
    const { env, sent } = authEnv();
    const headers = browserHeaders(await signIn(env, sent, ADMIN));
    const stats = await adminStats(env, headers, "7d", NOW);
    // No CF_ANALYTICS_API_TOKEN here, and no leads yet.
    expect(stats).toEqual({
      range: "7d",
      cloudflare: { status: "not-configured" },
      visitors: 0,
      leads: 0,
    });
    const overview = await adminOverview(env, headers);
    expect(overview.leads).toEqual([]);
  });
});

describe("uniqueVisitors", () => {
  it("counts distinct visitors in the window, without owners", async () => {
    const insert = workerEnv.DB.prepare(
      "INSERT INTO pageviews (id, ts, path, locale, visitor, is_owner) VALUES (?, ?, '/', 'es', ?, ?)"
    );
    await workerEnv.DB.batch([
      insert.bind("a", "2026-11-28T10:00:00.000Z", "v1", 0),
      insert.bind("b", "2026-11-28T11:00:00.000Z", "v1", 0),
      insert.bind("c", "2026-11-28T12:00:00.000Z", "v2", 0),
      insert.bind("d", "2026-11-28T13:00:00.000Z", "owner", 1),
      // Before the window.
      insert.bind("e", "2026-11-01T00:00:00.000Z", "v3", 0),
    ]);
    expect(await uniqueVisitors(workerEnv.DB, "2026-11-22T05:30:00.000Z")).toBe(
      2
    );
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

  it("links the Sheet, each Doc that exists, and the sync runs", () => {
    expect(
      linksFrom({
        sheetId: "1Wpr39yhc8BtLfvtxft3DtxuY0DjeXnVKuYo_HB6Rw8M",
        docs: { inicio: "doc-home", contacto: "", consultoria: null },
      })
    ).toEqual({
      sheet:
        "https://docs.google.com/spreadsheets/d/1Wpr39yhc8BtLfvtxft3DtxuY0DjeXnVKuYo_HB6Rw8M/edit",
      docs: [
        {
          page: "inicio",
          url: "https://docs.google.com/document/d/doc-home/edit",
        },
      ],
      sync: "https://github.com/eddyhdzg/leanmethodsmx/actions/workflows/sync-content.yml",
    });
  });

  it("hides the card when the file is not the expected shape", () => {
    expect(linksFrom({ sheet: "no-id-field" })).toBeNull();
  });
});
