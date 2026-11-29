import { m } from "@/paraglide/messages.js";
import type { Granularity } from "./admin-range";

/**
 * Numbers, places and dates on the /admin screen. Every date formatter names
 * its time zone, so the label is the same on any host.
 */
const NUMBER = new Intl.NumberFormat("es-MX");
const REGION = new Intl.DisplayNames(["es-MX"], { type: "region" });
const COUNTRY_CODE = /^[A-Z]{2}$/u;

const DEVICE: Record<string, () => string> = {
  desktop: m.admin_device_desktop,
  mobile: m.admin_device_mobile,
  tablet: m.admin_device_tablet,
};

export const formatNumber = (value: number) => NUMBER.format(value);

/** Web Analytics' device type in Spanish, or as it came. */
export const deviceLabel = (key: string) =>
  DEVICE[key.toLowerCase()]?.() ?? key;

/** A two-letter country code as its Spanish name, or the text as it came. */
export function countryLabel(code: string): string {
  try {
    return COUNTRY_CODE.test(code) ? (REGION.of(code) ?? code) : code;
  } catch {
    return code;
  }
}

// Lead times and hours read on Monterrey's clock, like the cohort dates.
const MONTERREY = "America/Monterrey";

// Web Analytics groups days by UTC date, so a day label is a UTC date.
const DAY_LABEL = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const HOUR_LABEL = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: MONTERREY,
});

const STAMP_LABEL = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: MONTERREY,
});

/** A chart bucket (`2026-11-28`, or an hour's instant) as a short label. */
export function bucketLabel(bucket: string, unit: Granularity): string {
  const date = new Date(unit === "day" ? `${bucket}T00:00:00Z` : bucket);
  if (Number.isNaN(date.getTime())) {
    return bucket;
  }
  return unit === "day" ? DAY_LABEL.format(date) : HOUR_LABEL.format(date);
}

/** An ISO instant as Monterrey's date and time, or the raw text. */
export function formatStamp(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : STAMP_LABEL.format(date);
}
