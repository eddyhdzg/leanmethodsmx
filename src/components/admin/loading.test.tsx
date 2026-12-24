import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { granularity, RANGES, rangeBuckets } from "@/lib/admin-range";
import { contentLinks } from "@/server/admin/content-sources";
import type { TopRow } from "./cards";
import { ContentCard, Kpi, LeadsCard, TopTable } from "./cards";
import { VisitsChart, VisitsChartLoading } from "./visits-chart";

// A card takes the room it will keep while its data loads: the same boxes,
// with the same classes, and bars where the data will go.

const CHART_BAR = /<div[^>]*style="height:[^>]*><\/div>/gu;
const SKELETON = /<div[^>]*data-slot="skeleton"[^>]*><\/div>/gu;
const INLINE = /<\/?(?:a|span)\b[^>]*>/gu;
const FOR_READERS = / (?:aria-[\w-]+|role)="[^"]*"/gu;
const TAG = /<[^>]+>/gu;
/** A parser closes the <p> at the <div>, and hydration then fails. */
const DIV_IN_P = /<p\b(?:(?!<\/p>).)*<div/u;

/** A card's boxes, in order: no text, links, bars or ARIA. */
const boxes = (html: string) =>
  html
    .replace(CHART_BAR, "<bar>")
    .replace(SKELETON, "")
    .replace(INLINE, "")
    .replace(FOR_READERS, "")
    .match(TAG);

const kpi = (value: number | undefined) => (
  <Kpi label="Contactos" missing="No disponible" source="D1" value={value} />
);

const table = (rows: TopRow[] | undefined) => (
  <TopTable
    column="Página"
    expected={3}
    metric="Vistas"
    rows={rows}
    title="Páginas más vistas"
  />
);

const leads = ["1", "2", "3", "4", "5"].map((id) => ({
  id,
  ts: "2026-11-20T16:00:00.000Z",
  name: "Ana",
  email: "ana@example.com",
  program: "green-belt",
  notified: true,
}));

const CARDS = [
  { name: "a number", loading: kpi(undefined), loaded: kpi(1234) },
  {
    name: "a top table",
    loading: table(undefined),
    loaded: table(["a", "b", "c"].map((key) => ({ key, value: 1500 }))),
  },
  {
    name: "the leads",
    loading: <LeadsCard leads={undefined} />,
    loaded: <LeadsCard leads={leads} />,
  },
  {
    name: "the content links, one per page of the site",
    loading: <ContentCard content={undefined} />,
    loaded: (
      <ContentCard
        content={contentLinks() ?? { docs: [], sheet: "", sync: "" }}
      />
    ),
  },
  ...RANGES.map((range) => ({
    name: `the ${range} chart`,
    loading: <VisitsChartLoading range={range} />,
    loaded: (
      <VisitsChart
        series={rangeBuckets(range, new Date("2026-12-23T15:30:00Z")).map(
          (bucket) => ({ bucket, pageViews: 2, visits: 1 })
        )}
        unit={granularity(range)}
      />
    ),
  })),
];

describe("a card while its data loads", () => {
  it.each(CARDS)("keeps the boxes of $name", ({ loaded, loading }) => {
    const html = renderToStaticMarkup(loading);
    expect(html).toContain('data-slot="skeleton"');
    expect(html).not.toMatch(DIV_IN_P);
    expect(boxes(html)).toEqual(boxes(renderToStaticMarkup(loaded)));
  });
});
