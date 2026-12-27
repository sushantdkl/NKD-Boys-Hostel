"use client";

import React, { useState, useTransition } from "react";
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  KpiRow,
  MiniStat,
  SectionTitle,
  Select,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { exactMoney } from "@/lib/format";
import { runReportAction } from "@/lib/server/actions/admin";

/* Reports.

   Every report on this screen is produced by the same query functions the
   module screens and the dashboard use. That is deliberate: a report is a
   different presentation of the same numbers, not a second implementation
   that can drift away from them. If a figure here disagrees with a module
   screen, one of them is a bug — they cannot legitimately differ. */

export default function ReportsPanel({ reports, initial, canExport }) {
  const [report, setReport] = useState(initial?.id ?? reports[0]?.id ?? "occupancy");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [result, setResult] = useState(initial?.result ?? null);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const definition = reports.find((r) => r.id === report);
  const groups = [...new Set(reports.map((r) => r.group))];

  function run(id = report, range = { from, to }) {
    setError(null);
    startTransition(async () => {
      const response = await runReportAction({
        report: id,
        from: range.from || undefined,
        to: range.to || undefined,
      });
      if (response.ok) setResult(response.data);
      else {
        setError(response.error);
        pushToast({ tone: "bad", message: response.error.message });
      }
    });
  }

  /* Switching report runs it straight away; the point of the screen is the
     numbers, not a second click to get them. */
  function choose(id) {
    setReport(id);
    run(id);
  }

  const columns = (result?.columns ?? []).map((column) => ({
    key: column.key,
    label: column.label,
    sortValue: column.money || column.numeric ? (row) => Number(row[column.key] ?? 0) : undefined,
    render: (row) => {
      const value = row[column.key];
      if (value == null || value === "") return <span className="text-xs text-faint">—</span>;
      if (column.money) return <span className="tnum text-xs">{exactMoney(value)}</span>;
      if (column.numeric) return <span className="tnum text-xs">{value}</span>;
      return <span className="text-xs">{String(value)}</span>;
    },
  }));

  return (
    <>
      <Card>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Report">
            <Select
              value={report}
              onChange={choose}
              options={groups.flatMap((group) =>
                reports.filter((r) => r.group === group).map((r) => ({ value: r.id, label: `${group} · ${r.label}` }))
              )}
            />
          </Field>
          <Field label="From" hint={definition?.dated ? undefined : "This report is a snapshot; dates do not apply."}>
            <input
              type="date"
              value={from}
              disabled={!definition?.dated}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50"
            />
          </Field>
          <Field label="To">
            <input
              type="date"
              value={to}
              min={from || undefined}
              disabled={!definition?.dated}
              onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50"
            />
          </Field>
          <div className="flex items-end">
            <Toolbar>
              <Button icon="fa-play" onClick={() => run()} disabled={pending}>
                {pending ? "Running…" : "Run report"}
              </Button>
              {definition?.dated && (from || to) && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setFrom("");
                    setTo("");
                    run(report, { from: "", to: "" });
                  }}
                  disabled={pending}
                >
                  Clear dates
                </Button>
              )}
            </Toolbar>
          </div>
        </div>
      </Card>

      {error && (
        <p className="mt-4 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>
      )}

      {result && (
        <>
          <SectionTitle title={result.title} subtitle={result.subtitle} />

          {result.totals?.length > 0 && (
            <KpiRow cols={Math.min(4, result.totals.length)}>
              {result.totals.map((total) => (
                <MiniStat key={total.label} label={total.label} value={total.value} tone="slate" icon="fa-chart-simple" />
              ))}
            </KpiRow>
          )}

          <Card padded={false} className="mt-4">
            <DataTable
              title={`${result.title} — ${result.rows.length} row(s)`}
              rows={result.rows}
              columns={columns}
              searchable
              searchKeys={result.columns.map((c) => c.key)}
              searchPlaceholder="Search this report…"
              exportable={canExport}
              pageSize={25}
              empty={
                <EmptyState
                  icon="fa-chart-column"
                  title="Nothing to report"
                  hint={
                    definition?.dated
                      ? "No records fall inside that date range. Widen it or clear the dates."
                      : "There is no data behind this report yet."
                  }
                />
              }
            />
          </Card>

          {!canExport && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
              <i className="fas fa-circle-info mt-0.5 text-brand" />
              You can read reports but not export them. Exporting resident and money data needs the report export
              permission.
            </p>
          )}
        </>
      )}

      <Toast toast={toast} />
    </>
  );
}
