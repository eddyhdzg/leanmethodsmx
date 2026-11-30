import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { formatStamp } from "@/lib/admin-format";
import { m } from "@/paraglide/messages.js";
import type { Lead } from "@/server/admin/leads";
import type { TopRow } from "./cards";
import { ContentCard, Kpi, LeadsCard, TopTable } from "./cards";

// Enough HTML reading for these cards: none nests a tag inside its own kind.
const ITEM = /<li>(?<html>.*?)<\/li>/gu;
const ROW = /<tr[^>]*>(?<html>.*?)<\/tr>/gu;
const CELL = /<td[^>]*>(?<html>.*?)<\/td>/gu;
const LINK = /<a (?<attrs>[^>]*)>(?<html>.*?)<\/a>/gu;
const ATTR = /(?<name>[\w-]+)="(?<value>[^"]*)"/gu;
const TAG = /<[^>]+>/gu;

const text = (html: string) => html.replace(TAG, "");

/** The text inside each match of `pattern`. */
const texts = (html: string, pattern: RegExp) =>
  [...html.matchAll(pattern)].map((match) => text(match.groups?.html ?? ""));

/** Each body row's cell texts (the header row has no <td>). */
const rows = (html: string) =>
  [...html.matchAll(ROW)]
    .map((row) => texts(row.groups?.html ?? "", CELL))
    .filter((cells) => cells.length > 0);

/** Each link's text and the attributes that open it. */
function links(html: string) {
  return [...html.matchAll(LINK)].map((link) => {
    const attrs = new Map(
      [...(link.groups?.attrs ?? "").matchAll(ATTR)].map((attr) => [
        attr.groups?.name,
        attr.groups?.value,
      ])
    );
    return {
      text: text(link.groups?.html ?? ""),
      href: attrs.get("href"),
      target: attrs.get("target"),
      rel: attrs.get("rel"),
    };
  });
}

const SHEET =
  "https://docs.google.com/spreadsheets/d/sheet-000000000000000000000/edit";
const DOC =
  "https://docs.google.com/document/d/doc-home-000000000000000000/edit";
const SYNC =
  "https://github.com/eddyhdzg/leanmethodsmx/actions/workflows/sync-content.yml";

describe("ContentCard", () => {
  it("links a Doc that exists and lists one still null as pending, unlinked", () => {
    const html = renderToStaticMarkup(
      <ContentCard
        content={{
          sheet: SHEET,
          docs: [
            { page: "inicio", url: DOC },
            { page: "consultoria", url: null },
          ],
          sync: SYNC,
        }}
      />
    );
    expect(texts(html, ITEM)).toEqual([
      m.admin_content_sheet(),
      "inicio (Google Doc)",
      "consultoria (Google Doc pendiente)",
      m.admin_content_sync(),
    ]);
    const opens = { target: "_blank", rel: "noreferrer" };
    expect(links(html)).toEqual([
      { text: m.admin_content_sheet(), href: SHEET, ...opens },
      { text: "inicio (Google Doc)", href: DOC, ...opens },
      { text: m.admin_content_sync(), href: SYNC, ...opens },
    ]);
  });
});

describe("Kpi", () => {
  const kpi = (value: number | null) =>
    renderToStaticMarkup(
      <Kpi
        label="Contactos"
        missing="No disponible"
        source="Este sitio, formulario de contacto"
        value={value}
      />
    );

  it("says its missing text while the value is null, and the number once there is one", () => {
    expect(text(kpi(null))).toContain("No disponible");
    expect(text(kpi(1234))).toContain("1,234");
    expect(kpi(1234)).not.toContain("No disponible");
  });
});

describe("TopTable", () => {
  const table = (data: TopRow[]) =>
    renderToStaticMarkup(
      <TopTable
        column="Página"
        metric="Vistas"
        rows={data}
        title="Páginas más vistas"
      />
    );

  it("lists each row with its count, or says the range has none", () => {
    const html = table([{ key: "/contacto", value: 1500 }]);
    expect(rows(html)).toEqual([["/contacto", "1,500"]]);
    expect(html).not.toContain(m.admin_none());
    expect(table([])).toContain(m.admin_none());
  });
});

describe("LeadsCard", () => {
  const ana: Lead = {
    id: "1",
    ts: "2026-11-20T16:00:00.000Z",
    name: "Ana",
    email: "ana@example.com",
    program: "green-belt",
    notified: true,
  };
  const luis: Lead = {
    id: "2",
    ts: "2026-11-28T10:00:00.000Z",
    name: "Luis",
    email: "luis@example.com",
    program: "otro",
    notified: false,
  };

  it("says the leads are unavailable while D1 cannot answer", () => {
    const html = renderToStaticMarkup(<LeadsCard leads={null} />);
    expect(html).toContain(m.admin_leads_unavailable());
    expect(html).not.toContain("<table");
  });

  it("says there are none yet", () => {
    const html = renderToStaticMarkup(<LeadsCard leads={[]} />);
    expect(html).toContain(m.admin_leads_empty());
    expect(html).not.toContain("<table");
  });

  it("lists each lead's date, name, email link, program and whether the alert went out", () => {
    const html = renderToStaticMarkup(<LeadsCard leads={[ana, luis]} />);
    expect(rows(html)).toEqual([
      [formatStamp(ana.ts), "Ana", "ana@example.com", "green-belt", "Enviado"],
      [formatStamp(luis.ts), "Luis", "luis@example.com", "otro", "Pendiente"],
    ]);
    expect(links(html).map((link) => link.href)).toEqual([
      "mailto:ana@example.com",
      "mailto:luis@example.com",
    ]);
  });
});
