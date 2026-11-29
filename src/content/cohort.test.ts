import { describe, expect, it } from "vitest";
import { CONTENT_TIME_ZONE, calendarDate, isUpcoming } from "./cohort";

// 03:00 UTC on Nov 29 is still Nov 28 (21:00) in Monterrey. The host zone is
// set by scripts/tz-test.sh; every assertion must hold in all three.
const LATE_ON_THE_28TH = new Date("2026-11-29T03:00:00Z");
// 07:00 UTC on Nov 29 is 01:00 on Nov 29 in Monterrey.
const EARLY_ON_THE_29TH = new Date("2026-11-29T07:00:00Z");

describe("calendarDate", () => {
  it("reads the day in Monterrey, not on the host", () => {
    expect(CONTENT_TIME_ZONE).toBe("America/Monterrey");
    expect(calendarDate(LATE_ON_THE_28TH)).toBe("2026-11-28");
    expect(calendarDate(EARLY_ON_THE_29TH)).toBe("2026-11-29");
  });

  it("takes another zone when asked", () => {
    expect(calendarDate(LATE_ON_THE_28TH, "Australia/Sydney")).toBe(
      "2026-11-29"
    );
    expect(calendarDate(LATE_ON_THE_28TH, "UTC")).toBe("2026-11-29");
  });

  it("pads months and days", () => {
    expect(calendarDate(new Date("2027-01-05T18:00:00Z"))).toBe("2027-01-05");
  });
});

describe("isUpcoming", () => {
  const endsOnThe28th = { end: "2026-11-28" };

  it("keeps a cohort through its last day in Monterrey", () => {
    expect(isUpcoming(endsOnThe28th, LATE_ON_THE_28TH)).toBe(true);
  });

  it("drops it the next day", () => {
    expect(isUpcoming(endsOnThe28th, EARLY_ON_THE_29TH)).toBe(false);
  });

  it("keeps a cohort that has not started", () => {
    expect(isUpcoming({ end: "2027-03-01" }, LATE_ON_THE_28TH)).toBe(true);
  });
});
