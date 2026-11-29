import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VisitsChart } from "./visits-chart";

describe("VisitsChart", () => {
  it("shows the period's visits in its caption, not only on hover", () => {
    const html = renderToStaticMarkup(
      <VisitsChart
        series={[
          { bucket: "2026-11-27", pageViews: 1500, visits: 1200 },
          { bucket: "2026-11-28", pageViews: 40, visits: 34 },
        ]}
        unit="day"
      />
    );
    const caption = html.slice(
      html.indexOf("<figcaption"),
      html.indexOf("</figcaption>")
    );
    expect(caption).toContain("Visitas en el periodo");
    expect(caption).toContain("1,234");
  });
});
