import type { Cohort } from "./schema";

/**
 * Cohort dates are calendar days where the classes are run. Monterrey has had
 * no daylight saving time since 2022 (UTC-6 all year).
 */
export const CONTENT_TIME_ZONE = "America/Monterrey";

/**
 * The calendar day (`YYYY-MM-DD`) that `now` falls on in `timeZone`. Never the
 * host's day: the Worker runs in UTC, CI and a laptop anywhere, so
 * `toISOString()` or `getDate()` would move a cohort's last day by one.
 */
export function calendarDate(
  now: Date,
  timeZone: string = CONTENT_TIME_ZONE
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** Listed through its last class day, gone the day after. */
export function isUpcoming(cohort: Pick<Cohort, "end">, now: Date): boolean {
  return cohort.end >= calendarDate(now);
}

// `estado` values that take a cohort off the site, accents and case aside.
const HIDDEN_STATUS = /^(?:pasad|cancelad)[ao]s?$/u;

function isHidden(status: string | null): boolean {
  const word = (status ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
  return HIDDEN_STATUS.test(word);
}

/**
 * The cohorts a page lists on `now`: not marked past or cancelled in the
 * Sheet, not ended in Monterrey, soonest first. Pages render with the build
 * date, so a rebuild drops a cohort that has since ended.
 */
export function upcomingCohorts<
  T extends Pick<Cohort, "end" | "start" | "status">,
>(cohorts: readonly T[], now: Date): T[] {
  return cohorts
    .filter((cohort) => !isHidden(cohort.status) && isUpcoming(cohort, now))
    .sort((a, b) => a.start.localeCompare(b.start));
}
