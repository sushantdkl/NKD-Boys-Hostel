"use client";

import React from "react";
import { Badge, Card, Dot, EmptyState, KpiRow, MiniStat, Progress, SectionTitle } from "@/components/admin/ui";
import { Donut, ChartLegend } from "@/components/admin/charts";
import { exactMoney, fmtDate, money } from "@/lib/format";

/* The end-of-day picture: what was scheduled, what got done, and what is still
   outstanding. Printable — the `no-print` utilities on the shell keep the nav
   and chrome off the page. */

const STATUS_TONE = {
  PENDING: "slate",
  ASSIGNED: "info",
  IN_PROGRESS: "warn",
  COMPLETED: "ok",
  VERIFIED: "ok",
  SKIPPED: "bad",
};

export default function DailyReportPanel({ tasks, summary, maintenance }) {
  const done = summary.completed + summary.verified;
  const rate = summary.total > 0 ? (done / summary.total) * 100 : 0;
  const openMaintenance = maintenance.filter((m) => !["COMPLETED", "CANCELLED"].includes(m.status));

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Scheduled today" value={summary.total} tone="slate" icon="glyph-ListChecks" />
        <MiniStat label="Done" value={done} tone="ok" icon="glyph-CircleCheck" />
        <MiniStat label="Outstanding" value={summary.pending + summary.inProgress} tone={summary.pending ? "warn" : "ok"} icon="glyph-Hourglass" />
        <MiniStat label="Skipped" value={summary.skipped} tone={summary.skipped ? "bad" : "slate"} icon="glyph-CircleX" />
      </KpiRow>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <SectionTitle title="Today's round" subtitle={fmtDate(new Date().toISOString().slice(0, 10))} />
          {summary.total === 0 ? (
            <EmptyState
              icon="glyph-BrushCleaning"
              title="Nothing scheduled today"
              hint="Generate the daily round from the Cleaning Tasks tab."
            />
          ) : (
            <>
              <Progress
                value={rate}
                tone={rate >= 90 ? "ok" : rate >= 50 ? "warn" : "bad"}
                label="Completion"
                right={`${done} of ${summary.total}`}
              />
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
                {tasks.map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Dot tone={STATUS_TONE[task.status]} />
                      <span className="min-w-0">
                        <span className="block truncate text-body text-ink">
                          {task.roomNumber ? `Room ${task.roomNumber}` : "Property-wide"}
                          {task.bedLabel && ` · bed ${task.bedLabel}`}
                        </span>
                        <span className="block text-xs text-muted">
                          {task.type.toLowerCase().replace(/_/g, " ")}
                          {task.assignedToName && ` · ${task.assignedToName}`}
                        </span>
                      </span>
                    </span>
                    <Badge tone={STATUS_TONE[task.status]}>{task.status.toLowerCase().replace(/_/g, " ")}</Badge>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>

        <Card>
          <SectionTitle title="Breakdown" />
          {summary.total === 0 ? (
            <EmptyState icon="glyph-ChartPie" title="Nothing to chart yet" />
          ) : (
            <div className="text-center">
              <Donut
                size={168}
                thickness={20}
                segments={[
                  { label: "Done", value: done, tone: "green" },
                  { label: "In progress", value: summary.inProgress, tone: "amber" },
                  { label: "Pending", value: summary.pending, tone: "blue" },
                  { label: "Skipped", value: summary.skipped, tone: "red" },
                ].filter((s) => s.value > 0)}
                centerValue={`${Math.round(rate)}%`}
                centerLabel="done"
              />
              <div className="mt-4 text-left">
                <ChartLegend
                  segments={[
                    { label: "Done", value: done, tone: "green" },
                    { label: "In progress", value: summary.inProgress, tone: "amber" },
                    { label: "Pending", value: summary.pending, tone: "blue" },
                    { label: "Skipped", value: summary.skipped, tone: "red" },
                  ].filter((s) => s.value > 0)}
                />
              </div>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <SectionTitle title="Maintenance still open" subtitle="Anything housekeeping should know is being worked on" />
        {openMaintenance.length === 0 ? (
          <EmptyState icon="glyph-CircleCheck" title="No open maintenance" hint="Every job has been completed or cancelled." />
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {openMaintenance.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold text-ink">{m.title}</span>
                  <span className="block text-xs text-muted">
                    {m.code}
                    {m.roomNumber && ` · room ${m.roomNumber}`}
                    {m.assignedToName && ` · ${m.assignedToName}`}
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  {m.estimatedCost && <span className="tnum text-xs text-muted">{exactMoney(m.estimatedCost)}</span>}
                  <Badge tone={m.status === "ON_HOLD" ? "bad" : m.status === "IN_PROGRESS" ? "warn" : "info"}>
                    {m.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
