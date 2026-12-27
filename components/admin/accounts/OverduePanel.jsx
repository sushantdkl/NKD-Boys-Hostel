"use client";

import React, { useState } from "react";
import {
  Avatar,
  Badge,
  Card,
  DataTable,
  DetailList,
  Drawer,
  EmptyState,
  KpiRow,
  MiniStat,
  SectionTitle,
} from "@/components/admin/ui";
import { HBarChart } from "@/components/admin/charts";
import { exactMoney, fmtDate, money } from "@/lib/format";

/* Ageing and defaulters. Both are derived from the same open invoice balances,
   so the buckets and the per-resident totals always agree. */

export default function OverduePanel({ ageing, defaulters }) {
  const [selected, setSelected] = useState(null);

  const totalOutstanding = ageing.reduce((t, b) => t + Number(b.amount), 0);
  const overdueOnly = ageing.filter((b) => b.key !== "current");
  const totalOverdue = overdueOnly.reduce((t, b) => t + Number(b.amount), 0);
  const worst = ageing.find((b) => b.key === "d90plus");

  const columns = [
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={row.residentName} size="sm" tone={row.daysOverdue > 60 ? "bad" : "dark"} />
          <div className="min-w-0">
            <span className="block truncate font-semibold text-ink">{row.residentName}</span>
            <span className="block truncate text-xs text-muted">
              {row.residentCode} · {row.residentPhone ?? "no phone"}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "residentStatus",
      label: "Status",
      render: (row) => (
        <Badge tone={row.residentStatus === "CHECKED_OUT" ? "bad" : row.residentStatus === "ACTIVE" ? "ok" : "warn"}>
          {row.residentStatus.toLowerCase().replace(/_/g, " ")}
        </Badge>
      ),
    },
    {
      key: "invoiceCount",
      label: "Invoices",
      render: (row) => <span className="tnum text-xs">{row.invoiceCount}</span>,
    },
    {
      key: "daysOverdue",
      label: "Oldest",
      sortValue: (row) => row.daysOverdue,
      render: (row) => (
        <span className={`text-xs font-semibold ${row.daysOverdue > 60 ? "text-bad" : row.daysOverdue > 0 ? "text-warn" : "text-muted"}`}>
          {row.daysOverdue > 0 ? `${row.daysOverdue} days overdue` : "Not yet due"}
        </span>
      ),
    },
    {
      key: "outstanding",
      label: "Owed",
      sortValue: (row) => Number(row.outstanding),
      render: (row) => <span className="tnum text-xs font-bold text-bad">{exactMoney(row.outstanding)}</span>,
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Total outstanding" value={money(totalOutstanding.toFixed(2), { compact: true })} tone="warn" icon="fa-file-invoice-dollar" />
        <MiniStat label="Past due" value={money(totalOverdue.toFixed(2), { compact: true })} tone={totalOverdue > 0 ? "bad" : "ok"} icon="fa-clock" />
        <MiniStat label="Over 90 days" value={money((worst ? Number(worst.amount) : 0).toFixed(2), { compact: true })} tone={worst && Number(worst.amount) > 0 ? "bad" : "ok"} icon="fa-triangle-exclamation" />
        <MiniStat label="Residents owing" value={defaulters.length} tone={defaulters.length ? "warn" : "ok"} icon="fa-users" />
      </KpiRow>

      <Card className="mt-4">
        <SectionTitle title="Ageing buckets" subtitle="Every open balance, sorted by how late it is" />
        {totalOutstanding === 0 ? (
          <EmptyState icon="fa-circle-check" title="Nothing outstanding" hint="Every issued invoice has been settled in full." />
        ) : (
          <>
            <HBarChart
              money
              bars={ageing
                .filter((b) => Number(b.amount) > 0)
                .map((b) => ({
                  label: `${b.label} (${b.count})`,
                  value: Number(b.amount),
                  tone: b.key === "current" ? "blue" : b.key === "d90plus" ? "red" : "amber",
                }))}
            />
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-5">
              {ageing.map((bucket) => (
                <button
                  key={bucket.key}
                  type="button"
                  onClick={() => bucket.count > 0 && setSelected(bucket)}
                  disabled={bucket.count === 0}
                  className="rounded-lg border border-line bg-surface-2 p-3 text-left transition enabled:hover:border-line-strong disabled:opacity-60"
                >
                  <p className="text-[0.625rem] font-bold uppercase tracking-wider text-muted">{bucket.label}</p>
                  <p className={`tnum mt-1 text-sm font-bold ${bucket.key === "current" ? "text-ink" : "text-bad"}`}>
                    {money(bucket.amount)}
                  </p>
                  <p className="text-[0.6875rem] text-muted">
                    {bucket.count} invoice{bucket.count === 1 ? "" : "s"}
                  </p>
                </button>
              ))}
            </div>
          </>
        )}
      </Card>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Residents with balances owing"
          rows={defaulters}
          columns={columns}
          searchable
          searchKeys={["residentName", "residentCode", "residentPhone"]}
          searchPlaceholder="Name, code or phone…"
          exportable
          pageSize={20}
          initialSort={{ key: "outstanding", dir: "desc" }}
          empty={
            <EmptyState
              icon="fa-circle-check"
              title="Nobody owes anything"
              hint="Every resident's account is settled."
            />
          }
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.label}
        subtitle={selected ? `${selected.count} invoice(s) · ${exactMoney(selected.amount)}` : undefined}
        width="max-w-lg"
      >
        {selected && (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {selected.invoices.map((invoice) => (
              <li key={invoice.id} className="px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-[0.8125rem] font-semibold text-ink">{invoice.number}</span>
                    <span className="block truncate text-xs text-muted">
                      {invoice.residentName} · {invoice.residentCode ?? "—"}
                    </span>
                  </span>
                  <span className="flex-none text-right">
                    <span className="tnum block text-[0.8125rem] font-bold text-bad">{exactMoney(invoice.balance)}</span>
                    {invoice.daysOverdue > 0 && (
                      <span className="block text-[0.6875rem] text-muted">{invoice.daysOverdue} days late</span>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    </>
  );
}
