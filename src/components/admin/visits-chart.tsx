import { bucketLabel, formatNumber } from "@/lib/admin-format";
import type { Granularity } from "@/lib/admin-range";
import { m } from "@/paraglide/messages.js";
import type { Bucket } from "@/server/admin/cloudflare-analytics";

/** Visits per hour (24 h) or per day, as CSS bars. Its own chunk: the
 * dashboard lazy-loads it. */
export function VisitsChart({
  series,
  unit,
}: Readonly<{ series: Bucket[]; unit: Granularity }>) {
  const max = Math.max(1, ...series.map((point) => point.visits));
  const total = series.reduce((sum, point) => sum + point.visits, 0);
  const [first] = series;
  const last = series.at(-1);
  return (
    <figure className="border-border bg-card rounded-lg border p-4">
      <figcaption className="font-ui flex items-baseline justify-between gap-2 font-semibold">
        <span>{m.admin_chart_title()}</span>
        <span className="text-2xl tabular-nums">{formatNumber(total)}</span>
      </figcaption>
      <div
        aria-label={`${m.admin_chart_title()}: ${formatNumber(total)}`}
        className="mt-4 flex h-40 items-end gap-px"
        role="img"
      >
        {series.map((point) => (
          <div
            className="bg-primary min-h-px flex-1 rounded-t-sm"
            key={point.bucket}
            style={{ height: `${(point.visits / max) * 100}%` }}
            title={`${bucketLabel(point.bucket, unit)}: ${formatNumber(point.visits)}`}
          />
        ))}
      </div>
      <div className="text-muted-foreground mt-2 flex justify-between text-xs">
        <span>{first ? bucketLabel(first.bucket, unit) : null}</span>
        <span>{last ? bucketLabel(last.bucket, unit) : null}</span>
      </div>
    </figure>
  );
}
