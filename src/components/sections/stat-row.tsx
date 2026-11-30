/**
 * Big numerals over small labels (the training page's 10,521 Champions,
 * 1,813 Green Belts...). A description list: each label is read before its
 * number, and shown under it. `value` arrives formatted for the page's
 * language.
 */
export function StatRow({
  stats,
}: Readonly<{ stats: readonly { label: string; value: string }[] }>) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-10 text-center md:grid-cols-4">
      {stats.map((stat) => (
        <div className="flex flex-col-reverse gap-1" key={stat.label}>
          <dt className="text-muted-foreground text-sm text-balance">
            {stat.label}
          </dt>
          <dd className="font-ui text-statement text-4xl font-medium md:text-5xl">
            {stat.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
