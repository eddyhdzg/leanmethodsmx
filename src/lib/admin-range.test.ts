import { describe, expect, it } from "vitest";
import { bucketLabel, formatStamp } from "./admin-format";
import {
  bucketKey,
  granularity,
  isRange,
  RANGES,
  rangeBuckets,
  rangeWindow,
} from "./admin-range";

// pnpm test runs this file under UTC, America/Chicago and Australia/Sydney:
// every expectation below must hold in all three.
const NOW = new Date("2026-11-29T05:30:00.000Z");

describe("rangeWindow", () => {
  it("ends now and reaches back exactly one, seven or thirty days", () => {
    expect(rangeWindow("24h", NOW)).toEqual({
      from: "2026-11-28T05:30:00.000Z",
      to: "2026-11-29T05:30:00.000Z",
    });
    expect(rangeWindow("7d", NOW).from).toBe("2026-11-22T05:30:00.000Z");
    expect(rangeWindow("30d", NOW).from).toBe("2026-10-30T05:30:00.000Z");
  });

  it("charts 24 h by hour and the rest by day", () => {
    expect(RANGES.map(granularity)).toEqual(["hour", "day", "day"]);
  });

  it("knows its ranges and nothing else", () => {
    expect(RANGES.every(isRange)).toBe(true);
    expect(isRange("1y")).toBe(false);
    expect(isRange(undefined)).toBe(false);
  });
});

describe("rangeBuckets", () => {
  it("lists every UTC hour of the last 24 h, oldest first", () => {
    const hours = rangeBuckets("24h", NOW);
    expect(hours).toHaveLength(25);
    expect(hours[0]).toBe("2026-11-28T05:00:00Z");
    expect(hours.at(-1)).toBe("2026-11-29T05:00:00Z");
  });

  it("lists every UTC date the 7 and 30 day windows touch", () => {
    const week = rangeBuckets("7d", NOW);
    expect(week[0]).toBe("2026-11-22");
    expect(week.at(-1)).toBe("2026-11-29");
    expect(week).toHaveLength(8);
    expect(rangeBuckets("30d", NOW)).toHaveLength(31);
  });

  it("keys a bucket the way Web Analytics groups it", () => {
    const at = new Date("2026-11-28T14:37:12.000Z");
    expect(bucketKey(at, "day")).toBe("2026-11-28");
    expect(bucketKey(at, "hour")).toBe("2026-11-28T14:00:00Z");
  });
});

describe("labels", () => {
  it("labels a Web Analytics day as that UTC date", () => {
    const label = bucketLabel("2026-11-28", "day");
    expect(label).toContain("28");
    expect(label.toLowerCase()).toContain("nov");
  });

  it("labels an hour on Monterrey's clock", () => {
    // 05:00 UTC is 23:00 the evening before in Monterrey (UTC-6).
    expect(bucketLabel("2026-11-29T05:00:00Z", "hour")).toBe("23:00");
  });

  it("dates a lead on Monterrey's calendar, not the host's", () => {
    // 02:00 UTC on Nov 29 is still Nov 28 in Monterrey.
    expect(formatStamp("2026-11-29T02:00:00.000Z")).toContain("28");
  });

  it("leaves what it cannot read as it is", () => {
    expect(bucketLabel("ayer", "day")).toBe("ayer");
    expect(formatStamp("pronto")).toBe("pronto");
  });
});
