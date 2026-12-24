import {
  keepPreviousData,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { countryLabel, deviceLabel } from "@/lib/admin-format";
import type { Range } from "@/lib/admin-range";
import { RANGES } from "@/lib/admin-range";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import type { CloudflareAnalytics } from "@/server/admin/cloudflare-analytics";
import {
  getAdminCounts,
  getAdminOverview,
  getAdminTraffic,
} from "@/server/admin/functions";
import { ContentCard, Kpi, LeadsCard, TopTable } from "./cards";
import { VisitsChart, VisitsChartLoading } from "./visits-chart";

const RANGE_LABEL: Record<Range, () => string> = {
  "24h": m.admin_range_24h,
  "7d": m.admin_range_7d,
  "30d": m.admin_range_30d,
};

const MAIN = "mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6";

/** /admin for an allowlisted session. Data loads in the browser through the
 * admin server functions, so the HTML itself carries none. */
export function AdminDashboard({ range }: Readonly<{ range: Range }>) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false },
        },
      })
  );
  return (
    <QueryClientProvider client={client}>
      <main className={MAIN}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-primary text-3xl italic">
            {m.admin_heading()}
          </h1>
          <SignOut />
        </header>
        <RangePicker range={range} />
        <Counts range={range} />
        <Traffic range={range} />
        <Overview />
      </main>
    </QueryClientProvider>
  );
}

/** Signed in, but not on the allowlist. The gate already answered 403. */
export function AdminDenied() {
  return (
    <main className={MAIN}>
      <h1 className="font-display text-primary text-3xl italic">
        {m.admin_denied_title()}
      </h1>
      <p className="text-muted-foreground">{m.admin_denied_body()}</p>
      <div>
        <SignOut />
      </div>
    </main>
  );
}

/** A full load afterwards, so nothing cached from the session survives. */
async function signOut() {
  await fetch("/api/auth/sign-out", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  window.location.assign("/admin/entrar");
}

function SignOut() {
  return (
    <Button className="min-h-11" onClick={signOut} variant="outline">
      {m.admin_sign_out()}
    </Button>
  );
}

function RangePicker({ range }: Readonly<{ range: Range }>) {
  return (
    <nav aria-label={m.admin_range_label()}>
      <ul className="border-border bg-muted inline-flex gap-1 rounded-lg border p-1">
        {RANGES.map((option) => (
          <li key={option}>
            <Link
              aria-current={option === range ? "page" : undefined}
              className={cn(
                "font-ui inline-flex min-h-11 items-center rounded-md px-4 text-sm",
                option === range && "bg-background text-foreground shadow-sm",
                option !== range && "text-muted-foreground"
              )}
              search={{ rango: option }}
              to="/admin"
            >
              {RANGE_LABEL[option]()}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const Notice = ({ text }: Readonly<{ text: string }>) => (
  <p className="text-muted-foreground" role="status">
    {text}
  </p>
);

/**
 * The cards one query fills. Until its first answer they draw themselves with
 * bars for the data (cards.tsx), and a screen reader hears "Cargando…"; while
 * the last range's numbers stand in for the next one's, they dim.
 */
function QueryBlock({
  children,
  className,
  loading,
  stale = false,
}: Readonly<{
  children: ReactNode;
  className: string;
  loading: boolean;
  stale?: boolean;
}>) {
  return (
    <>
      {/* Beside the busy block, not in it: a busy one may go unread. */}
      {loading ? (
        <p className="sr-only" role="status">
          {m.admin_loading()}
        </p>
      ) : null}
      <div
        aria-busy={loading || stale}
        className={cn(className, stale && "opacity-60")}
      >
        {children}
      </div>
    </>
  );
}

/** The cards: one source (this site's D1) and one window, so visitors never
 * outnumber page views. Never waits for Cloudflare. */
function Counts({ range }: Readonly<{ range: Range }>) {
  const counts = useQuery({
    queryKey: ["admin", "counts", range],
    queryFn: () => getAdminCounts({ data: { range } }),
    placeholderData: keepPreviousData,
  });
  if (counts.isError) {
    return <Notice text={m.admin_error()} />;
  }
  return (
    <QueryBlock
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      loading={counts.isPending}
      stale={counts.isPlaceholderData}
    >
      <Kpi
        label={m.admin_kpi_visitors()}
        missing={m.admin_unavailable()}
        source={m.admin_source_first_party()}
        value={counts.data?.visitors}
      />
      <Kpi
        label={m.admin_kpi_pageviews()}
        missing={m.admin_unavailable()}
        source={m.admin_source_first_party()}
        value={counts.data?.views}
      />
      <Kpi
        label={m.admin_kpi_leads()}
        missing={m.admin_unavailable()}
        source={m.admin_source_leads()}
        value={counts.data?.leads}
      />
    </QueryBlock>
  );
}

/** The last range's chart stays, dimmed, while the next one loads. Its error
 * does not: the next range has not answered yet. */
const lastChart = (previous: CloudflareAnalytics | undefined) =>
  previous?.status === "error" ? undefined : previous;

/** Cloudflare's numbers under their own heading, loaded on their own. */
function Traffic({ range }: Readonly<{ range: Range }>) {
  const traffic = useQuery({
    queryKey: ["admin", "traffic", range],
    queryFn: () => getAdminTraffic({ data: { range } }),
    placeholderData: lastChart,
  });
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="font-ui font-semibold">{m.admin_source_cloudflare()}</h2>
        <p className="text-muted-foreground text-sm">
          {m.admin_cloudflare_note()}
        </p>
      </div>
      <TrafficBody
        analytics={traffic.data}
        failed={traffic.isError}
        range={range}
        stale={traffic.isPlaceholderData}
      />
    </section>
  );
}

function TrafficBody({
  analytics,
  failed,
  range,
  stale,
}: Readonly<{
  analytics: CloudflareAnalytics | undefined;
  failed: boolean;
  range: Range;
  stale: boolean;
}>) {
  if (failed || analytics?.status === "error") {
    return <Notice text={m.admin_error()} />;
  }
  if (analytics?.status === "not-configured") {
    return <Notice text={m.admin_not_configured_note()} />;
  }
  return (
    <QueryBlock
      className="flex flex-col gap-3"
      loading={!analytics}
      stale={stale}
    >
      {analytics ? (
        <VisitsChart series={analytics.series} unit={analytics.unit} />
      ) : (
        <VisitsChartLoading range={range} />
      )}
      {/* The site has more pages than a table lists, and a device is a
          desktop, a phone or a tablet: `expected` is what will come. */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <TopTable
          column={m.admin_col_page()}
          expected={10}
          metric={m.admin_col_views()}
          rows={analytics?.pages}
          title={m.admin_top_pages()}
        />
        <TopTable
          column={m.admin_col_site()}
          metric={m.admin_col_visits()}
          rows={analytics?.referrers}
          title={m.admin_top_referrers()}
        />
        <TopTable
          column={m.admin_col_country()}
          label={countryLabel}
          metric={m.admin_col_views()}
          rows={analytics?.countries}
          title={m.admin_top_countries()}
        />
        <TopTable
          column={m.admin_col_device()}
          expected={3}
          label={deviceLabel}
          metric={m.admin_col_views()}
          rows={analytics?.devices}
          title={m.admin_top_devices()}
        />
      </div>
    </QueryBlock>
  );
}

function Overview() {
  const overview = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () => getAdminOverview(),
  });
  if (overview.isError) {
    return <Notice text={m.admin_error()} />;
  }
  const { data } = overview;
  return (
    <QueryBlock className="flex flex-col gap-6" loading={overview.isPending}>
      <LeadsCard leads={data?.leads} />
      {data?.content === null ? null : <ContentCard content={data?.content} />}
    </QueryBlock>
  );
}
