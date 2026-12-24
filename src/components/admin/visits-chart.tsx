import type { ReactNode } from "react";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { bucketLabel, formatNumber } from "@/lib/admin-format";
import type { Granularity, Range } from "@/lib/admin-range";
import { m } from "@/paraglide/messages.js";
import type { Bucket } from "@/server/admin/cloudflare-analytics";

/** The chart's box around its bars, the same one while it loads. */
function Frame({
  children,
  first,
  last,
  total,
}: Readonly<{
  children: ReactNode;
  first: ReactNode;
  last: ReactNode;
  total: ReactNode;
}>) {
  return (
    <figure className="border-border bg-card rounded-lg border p-4">
      <figcaption className="font-ui flex items-baseline justify-between gap-2 font-semibold">
        <div>{m.admin_chart_title()}</div>
        <div className="text-2xl tabular-nums">{total}</div>
      </figcaption>
      {children}
      <div className="text-muted-foreground mt-2 flex justify-between text-xs">
        <div>{first}</div>
        <div>{last}</div>
      </div>
    </figure>
  );
}

const PLOT = "mt-4 flex h-40 items-end gap-px";

/** Visits per hour (24 h) or per day, as CSS bars. */
export function VisitsChart({
  series,
  unit,
}: Readonly<{ series: Bucket[]; unit: Granularity }>) {
  const max = Math.max(1, ...series.map((point) => point.visits));
  const total = series.reduce((sum, point) => sum + point.visits, 0);
  const [first] = series;
  const last = series.at(-1);
  return (
    <Frame
      first={first ? bucketLabel(first.bucket, unit) : null}
      last={last ? bucketLabel(last.bucket, unit) : null}
      total={formatNumber(total)}
    >
      <div
        aria-label={`${m.admin_chart_title()}: ${formatNumber(total)}`}
        className={PLOT}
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
    </Frame>
  );
}

/** How many bars a range draws. By hand: every route loads admin-range.ts, so
 * a call to its rangeBuckets would put it on the public pages
 * (loading.test.tsx checks these against it). */
const BARS: Record<Range, number> = { "24h": 25, "7d": 8, "30d": 31 };

/** The chart while its numbers load. */
export function VisitsChartLoading({ range }: Readonly<{ range: Range }>) {
  return (
    <Frame
      first={<SkeletonText className="w-8" />}
      last={<SkeletonText className="w-8" />}
      total={<SkeletonText className="w-24" />}
    >
      <div aria-hidden="true" className={PLOT}>
        {[...Array.from({ length: BARS[range] }).keys()].map((bar) => (
          <Skeleton
            className="flex-1 rounded-sm"
            key={bar}
            // Uneven, as traffic is, and the same on the server.
            style={{ height: `${30 + ((bar * 37) % 50)}%` }}
          />
        ))}
      </div>
    </Frame>
  );
}
