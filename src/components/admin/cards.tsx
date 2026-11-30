import type { ReactNode } from "react";
import { formatNumber, formatStamp } from "@/lib/admin-format";
import { m } from "@/paraglide/messages.js";
import type { ContentLinks } from "@/server/admin/content-sources";
import type { Lead } from "@/server/admin/leads";

const CARD = "rounded-lg border border-border bg-card p-4 text-card-foreground";

export function Kpi({
  label,
  source,
  value,
  missing,
}: Readonly<{
  label: string;
  source: string;
  value: number | null;
  /** What to say when `value` is null. */
  missing: string;
}>) {
  return (
    <div className={CARD}>
      <p className="font-ui text-muted-foreground text-sm">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        {value === null ? (
          <span className="text-muted-foreground text-base">{missing}</span>
        ) : (
          formatNumber(value)
        )}
      </p>
      <p className="text-muted-foreground mt-1 text-xs">{source}</p>
    </div>
  );
}

export interface TopRow {
  key: string;
  value: number;
}

export function TopTable({
  title,
  column,
  metric,
  rows,
  label = (key) => key,
}: Readonly<{
  title: string;
  column: string;
  metric: string;
  rows: TopRow[];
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
        <tbody>
          {rows.map((row) => (
            <tr className="border-border border-t" key={row.key}>
              <td className="max-w-0 truncate py-1 pr-2">{label(row.key)}</td>
              <td className="py-1 text-right tabular-nums">
                {formatNumber(row.value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? (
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

function LeadRows({ leads }: Readonly<{ leads: Lead[] }>) {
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
        <tbody>
          {leads.map((lead) => (
            <tr className="border-border border-t" key={lead.id}>
              <td className="py-1 pr-3 whitespace-nowrap">
                {formatStamp(lead.ts)}
              </td>
              <td className="py-1 pr-3">{lead.name}</td>
              <td className="py-1 pr-3">
                <a
                  className="text-primary underline"
                  href={`mailto:${lead.email}`}
                >
                  {lead.email}
                </a>
              </td>
              <td className="py-1 pr-3">{lead.program}</td>
              <td className="py-1">
                {lead.notified
                  ? m.admin_leads_notified_yes()
                  : m.admin_leads_notified_no()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LeadsCard({ leads }: Readonly<{ leads: Lead[] | null }>) {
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
      {leads.length === 0 ? (
        <p className="text-muted-foreground text-sm">{m.admin_leads_empty()}</p>
      ) : (
        <LeadRows leads={leads} />
      )}
    </Section>
  );
}

const LINK = "text-primary underline underline-offset-4";

export function ContentCard({ content }: Readonly<{ content: ContentLinks }>) {
  return (
    <Section title={m.admin_content_title()}>
      <p className="text-muted-foreground mb-3 text-sm">
        {m.admin_content_note()}
      </p>
      <ul className="flex flex-col gap-2 text-sm">
        <li>
          <a
            className={LINK}
            href={content.sheet}
            rel="noreferrer"
            target="_blank"
          >
            {m.admin_content_sheet()}
          </a>
        </li>
        {content.docs.map((doc) => (
          <li key={doc.page}>
            {doc.url === null ? (
              <span className="text-muted-foreground">
                {m.admin_content_doc_pending({ page: doc.page })}
              </span>
            ) : (
              <a
                className={LINK}
                href={doc.url}
                rel="noreferrer"
                target="_blank"
              >
                {m.admin_content_doc({ page: doc.page })}
              </a>
            )}
          </li>
        ))}
        <li>
          <a
            className={LINK}
            href={content.sync}
            rel="noreferrer"
            target="_blank"
          >
            {m.admin_content_sync()}
          </a>
        </li>
      </ul>
    </Section>
  );
}
