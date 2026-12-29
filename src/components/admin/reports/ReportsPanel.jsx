"use client";

import { Glyph } from "@/components/admin/Glyph";
import {ReportChart} from "./ReportChart";
import React, { useState, useTransition } from "react";
import {
  Button,
  Card,
  DataTable,
  DateRange,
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
import { runReportAction } from "@/server/actions/admin";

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
    setResult(null);
    setReport(id);
    run(id);
  }

  const columns = (result?.columns ?? []).map((column) => ({
    key: column.key,
    label: column.label,
    sortable:true,
    align:column.money || column.numeric ? "right" : "left",
    sortValue: column.money || column.numeric ? (row) => Number.parseFloat(row[column.key]) || 0 : undefined,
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
              disabled={pending}
              value={report}
              onChange={choose}
              options={groups.flatMap((group) =>
                reports.filter((r) => r.group === group).map((r) => ({ value: r.id, label: `${group} · ${r.label}` }))
              )}
            />
          </Field>
          <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} disabled={pending || !definition?.dated} />
          <div className="flex items-end">
            <Toolbar>
              <Button icon="glyph-Play" onClick={() => run()} disabled={pending}>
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

      {pending && <p role="status" className="my-3 text-muted">Loading report…</p>}
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>
      )}

      {!pending && !error && result && (
        <>
          <div className="mt-5"><SectionTitle title={result.title} subtitle={result.subtitle} /></div>

          {result.totals?.length > 0 && (
            <KpiRow cols={Math.min(4, result.totals.length)}>
              {result.totals.map((total) => (
                <MiniStat key={total.label} label={total.label} value={total.money ? exactMoney(total.value) : total.value} tone="slate" icon="glyph-ChartColumn" />
              ))}
            </KpiRow>
          )}

          <ReportChart report={report} rows={result.rows} history={result.history} />
          <div className="mt-4">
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
                  icon="glyph-ChartColumn"
                  title="Nothing to report"
                  hint={
                    definition?.dated
                      ? "No records fall inside that date range. Widen it or clear the dates."
                      : "There is no data behind this report yet."
                  }
                />
              }
            />
          </div>

          {!canExport && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
              <Glyph className="glyph-Info mt-0.5 text-brand" />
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
