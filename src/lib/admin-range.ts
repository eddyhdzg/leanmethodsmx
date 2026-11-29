/**
 * The /admin ranges and their windows. Epoch math only, so the host's zone
 * never matters (the Worker runs in UTC, a laptop does not). Labels live in
 * admin-format.ts, so the route that validates `?rango=` stays tiny.
 */
export const RANGES: readonly ["24h", "7d", "30d"] = ["24h", "7d", "30d"];

export type Range = (typeof RANGES)[number];

export const DEFAULT_RANGE: Range = "7d";

/** 24 h charts by hour, the rest by day. */
export type Granularity = "hour" | "day";

const DAYS: Record<Range, number> = { "24h": 1, "7d": 7, "30d": 30 };

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function isRange(value: unknown): value is Range {
  return RANGES.some((range) => range === value);
}

export function granularity(range: Range): Granularity {
  return range === "24h" ? "hour" : "day";
}

/** The window a range covers, ending now, as ISO-8601 instants. */
export function rangeWindow(
  range: Range,
  now: Date
): { from: string; to: string } {
  return {
    from: new Date(now.getTime() - DAYS[range] * DAY_MS).toISOString(),
    to: now.toISOString(),
  };
}

/**
 * A chart bucket's key: the UTC date (`2026-11-28`) or the UTC hour
 * (`2026-11-28T14:00:00Z`), the shapes Web Analytics groups by.
 */
export function bucketKey(instant: Date, unit: Granularity): string {
  const iso = instant.toISOString();
  return unit === "day" ? iso.slice(0, 10) : `${iso.slice(0, 13)}:00:00Z`;
}

/** Every bucket in a range, oldest first, so a quiet day still gets a bar. */
export function rangeBuckets(range: Range, now: Date): string[] {
  const unit = granularity(range);
  const step = unit === "hour" ? HOUR_MS : DAY_MS;
  const end = now.getTime();
  const first = Math.floor((end - DAYS[range] * DAY_MS) / step) * step;
  const buckets: string[] = [];
  for (let at = first; at <= end; at += step) {
    buckets.push(bucketKey(new Date(at), unit));
  }
  return buckets;
}
