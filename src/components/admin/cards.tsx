import type { ReactNode } from "react";
import { SkeletonRows, SkeletonText } from "@/components/ui/skeleton";
import { formatNumber, formatStamp } from "@/lib/admin-format";
import { m } from "@/paraglide/messages.js";
import type { ContentLinks } from "@/server/admin/content-sources";
import type { Lead } from "@/server/admin/leads";

// Data that is `undefined` is still loading: the card draws its own box, its
// titles and its labels, with bars where the data goes, so nothing moves when
// the answer comes (loading.test.tsx). `null` is an answer: nothing to show.

const CARD = "rounded-lg border border-border bg-card p-4 text-card-foreground";

export function Kpi({
  label,
  source,
  value,
  missing,
}: Readonly<{
  label: string;
  source: string;
  value: number | null | undefined;
  /** What to say when `value` is null. */
  missing: string;
}>) {
  return (
    <div className={CARD}>
      <p className="font-ui text-muted-foreground text-sm">{label}</p>
      <div className="mt-2 text-3xl font-semibold tabular-nums">
        {value === undefined ? <SkeletonText className="w-24" /> : null}
        {value === null ? (
          <span className="text-muted-foreground text-base">{missing}</span>
        ) : null}
        {typeof value === "number" ? formatNumber(value) : null}
      </div>
      <p className="text-muted-foreground mt-1 text-xs">{source}</p>
    </div>
  );
}

export interface TopRow {
  key: string;
  value: number;
}

function TopTableRow({
  name,
  value,
}: Readonly<{ name: ReactNode; value: ReactNode }>) {
  return (
    <tr className="border-border border-t">
      <td className="max-w-0 truncate py-1 pr-2">{name}</td>
      <td className="py-1 text-right tabular-nums">{value}</td>
    </tr>
  );
}

export function TopTable({
  title,
  column,
  metric,
  rows,
  expected = 5,
  label = (key) => key,
}: Readonly<{
  title: string;
  column: string;
  metric: string;
  rows: TopRow[] | undefined;
  /** Rows of bars while `rows` loads. The server sends ten at most. */
  expected?: number;
  label?: (key: string) => string;
}>) {
  return (
    <div className={CARD}>
      <table className="w-full text-sm">
        <caption className="font-ui mb-2 text-left font-semibold">
          {title}
        </caption>
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 text-left font-normal" scope="col">
              {column}
            </th>
            <th className="py-1 text-right font-normal" scope="col">
              {metric}
            </th>
          </tr>
        </thead>
        {rows ? (
          <tbody>
            {rows.map((row) => (
              <TopTableRow
                key={row.key}
                name={label(row.key)}
                value={formatNumber(row.value)}
              />
            ))}
          </tbody>
        ) : (
          <tbody aria-hidden="true">
            <SkeletonRows count={expected}>
              <TopTableRow
                name={<SkeletonText className="w-36" />}
                value={<SkeletonText className="w-8" />}
              />
            </SkeletonRows>
          </tbody>
        )}
      </table>
      {rows?.length === 0 ? (
        <p className="text-muted-foreground text-sm">{m.admin_none()}</p>
      ) : null}
    </div>
  );
}

function Section({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className={CARD}>
      <h2 className="font-ui mb-3 font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function LeadRow({
  date,
  email,
  name,
  notified,
  program,
}: Readonly<
  Record<"date" | "email" | "name" | "notified" | "program", ReactNode>
>) {
  return (
    <tr className="border-border border-t">
      <td className="py-1 pr-3 whitespace-nowrap">{date}</td>
      <td className="py-1 pr-3">{name}</td>
      <td className="py-1 pr-3">{email}</td>
      <td className="py-1 pr-3">{program}</td>
      <td className="py-1">{notified}</td>
    </tr>
  );
}

function LeadRows({ leads }: Readonly<{ leads: Lead[] | undefined }>) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-xl text-sm">
        <thead>
          <tr className="text-muted-foreground text-left">
            <th className="py-1 pr-3 font-normal" scope="col">
              {m.admin_leads_col_date()}
            </th>
            <th className="py-1 pr-3 font-normal" scope="col">
              {m.admin_leads_col_name()}
            </th>
            <th className="py-1 pr-3 font-normal" scope="col">
              {m.admin_leads_col_email()}
            </th>
            <th className="py-1 pr-3 font-normal" scope="col">
              {m.admin_leads_col_program()}
            </th>
            <th className="py-1 font-normal" scope="col">
              {m.admin_leads_col_notified()}
            </th>
          </tr>
        </thead>
        {leads ? (
          <tbody>
            {leads.map((lead) => (
              <LeadRow
                date={formatStamp(lead.ts)}
                email={
                  <a
                    className="text-primary underline"
                    href={`mailto:${lead.email}`}
                  >
                    {lead.email}
                  </a>
                }
                key={lead.id}
                name={lead.name}
                notified={
                  lead.notified
                    ? m.admin_leads_notified_yes()
                    : m.admin_leads_notified_no()
                }
                program={lead.program}
              />
            ))}
          </tbody>
        ) : (
          <tbody aria-hidden="true">
            {/* A guess: none to twenty will come. */}
            <SkeletonRows count={5}>
              <LeadRow
                date={<SkeletonText className="w-36" />}
                email={<SkeletonText className="w-40" />}
                name={<SkeletonText className="w-24" />}
                notified={<SkeletonText className="w-8" />}
                program={<SkeletonText className="w-24" />}
              />
            </SkeletonRows>
          </tbody>
        )}
      </table>
    </div>
  );
}

export function LeadsCard({
  leads,
}: Readonly<{ leads: Lead[] | null | undefined }>) {
  if (leads === null) {
    return (
      <Section title={m.admin_leads_title()}>
        <p className="text-muted-foreground text-sm">
          {m.admin_leads_unavailable()}
        </p>
      </Section>
    );
  }
  return (
    <Section title={m.admin_leads_title()}>
      {leads?.length === 0 ? (
        <p className="text-muted-foreground text-sm">{m.admin_leads_empty()}</p>
      ) : (
        <LeadRows leads={leads} />
      )}
    </Section>
  );
}

const LINK = "text-primary underline underline-offset-4";

/** Where a piece of the content lives. Its words are known before its URL:
 * until that comes they stand there as they will, but go nowhere. */
function SourceLink({
  children,
  href,
}: Readonly<{ children: ReactNode; href: string | undefined }>) {
  if (href === undefined) {
    return <span className={LINK}>{children}</span>;
  }
  return (
    <a className={LINK} href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  );
}

/** The Docs listed: one per page of the site (loading.test.tsx counts them). */
const DOCS = 15;

export function ContentCard({
  content,
}: Readonly<{ content: ContentLinks | undefined }>) {
  return (
    <Section title={m.admin_content_title()}>
      <p className="text-muted-foreground mb-3 text-sm">
        {m.admin_content_note()}
      </p>
      <ul className="flex flex-col gap-2 text-sm">
        <li>
          <SourceLink href={content?.sheet}>
            {m.admin_content_sheet()}
          </SourceLink>
        </li>
        {content ? null : (
          <SkeletonRows count={DOCS}>
            <li aria-hidden="true">
              <SkeletonText className="w-40" />
            </li>
          </SkeletonRows>
        )}
        {content?.docs.map((doc) => (
          <li key={doc.page}>
            {doc.url === null ? (
              <span className="text-muted-foreground">
                {m.admin_content_doc_pending({ page: doc.page })}
              </span>
            ) : (
              <SourceLink href={doc.url}>
                {m.admin_content_doc({ page: doc.page })}
              </SourceLink>
            )}
          </li>
        ))}
        <li>
          <SourceLink href={content?.sync}>{m.admin_content_sync()}</SourceLink>
        </li>
      </ul>
    </Section>
  );
}
