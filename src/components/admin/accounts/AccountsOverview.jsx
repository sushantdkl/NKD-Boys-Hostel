"use client";

import { Glyph } from "@/components/admin/Glyph";
import React from "react";
import { Badge, Card, EmptyState, KpiRow, Progress, SectionTitle, StatCard } from "@/components/admin/ui";
import { Donut, ChartLegend, HBarChart } from "@/components/admin/charts";
import { exactMoney, money, pct } from "@/lib/format";

/* The financial position, entirely derived. Where a figure would be zero
   because nothing has happened yet, the panel says so rather than drawing an
   empty chart that looks like a rendering fault. */

export default function AccountsOverview({ summary, billing, expenses, ageing, contractedMonthly }) {
  const hasMovement = Number(summary.collected) > 0 || Number(summary.paidOut) > 0;
  const overdueShare = Number(summary.expectedCollection) > 0
    ? (Number(summary.overdue) / Number(summary.expectedCollection)) * 100
    : 0;

  return (
    <div className="space-y-4">
      <KpiRow cols={4}>
        <StatCard
          label="Expected collection"
          value={money(summary.expectedCollection, { compact: true })}
          sub="Open invoice balances"
          icon="glyph-ReceiptText"
          tone="brand"
        />
        <StatCard
          label="Collected"
          value={money(summary.collected, { compact: true })}
          sub={`${summary.creditCount} receipt${summary.creditCount === 1 ? "" : "s"}`}
          icon="glyph-ArrowDown"
          tone="ok"
        />
        <StatCard
          label="Paid out"
          value={money(summary.paidOut, { compact: true })}
          sub={`${summary.debitCount} payment${summary.debitCount === 1 ? "" : "s"} and refunds`}
          icon="glyph-ArrowUp"
          tone="violet"
        />
        <StatCard
          label="Overdue"
          value={money(summary.overdue, { compact: true })}
          sub={overdueShare > 0 ? `${pct(overdueShare, 1)} of what is owed` : "Nothing past its due date"}
          icon="glyph-TriangleAlert"
          tone={Number(summary.overdue) > 0 ? "bad" : "ok"}
        />
      </KpiRow>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <SectionTitle title="This month" subtitle="Invoiced against collected" />
          {Number(billing.invoiced) === 0 ? (
            <EmptyState
              icon="glyph-Calendar"
              title="Nothing invoiced this month yet"
              hint="Run the monthly billing from the Billing module to raise rent and meal invoices for every open stay."
            />
          ) : (
            <>
              <div className="space-y-4">
                <Progress
                  value={billing.collectionRate}
                  tone={billing.collectionRate >= 80 ? "ok" : billing.collectionRate >= 50 ? "warn" : "bad"}
                  label="Collection rate"
                  right={`${exactMoney(billing.collected)} of ${exactMoney(billing.invoiced)}`}
                />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-4">
                <Figure label="Invoiced" value={exactMoney(billing.invoiced)} />
                <Figure label="Collected" value={exactMoney(billing.collected)} tone="ok" />
                <Figure label="Still to collect" value={exactMoney(billing.remaining)} tone="warn" />
                <Figure label="Refunded" value={exactMoney(billing.refunded)} tone={Number(billing.refunded) > 0 ? "bad" : undefined} />
              </div>
            </>
          )}

          {contractedMonthly && Number(contractedMonthly) > 0 && (
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
              <Glyph className="glyph-Repeat mt-0.5 text-brand" />
              Open stays contract {exactMoney(contractedMonthly)} of rent and meals per month. That is what the property
              expects to invoice each cycle, read from the stays themselves.
            </p>
          )}
        </Card>

        <Card>
          <SectionTitle title="Money in and out" />
          {!hasMovement ? (
            <EmptyState icon="glyph-Scale" title="No transactions yet" hint="Receipts and paid expenses appear here." />
          ) : (
            <div className="text-center">
              <Donut money title="Collections and paid expenses"
                size={168}
                thickness={20}
                segments={[
                  { label: "Collected", value: Number(summary.collected), tone: "green" },
                  { label: "Paid out", value: Number(summary.paidOut), tone: "red" },
                ]}
                centerValue={money(summary.net, { compact: true })}
                centerLabel="net"
              />
              <div className="mt-4 text-left">
                <ChartLegend
                  segments={[
                    { label: "Collected", value: Number(summary.collected), tone: "green" },
                    { label: "Paid out", value: Number(summary.paidOut), tone: "red" },
                  ]}
                  format={(v) => money(v.toFixed(2))}
                />
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <SectionTitle title="Ageing" subtitle="Open balances by how late they are" />
          {ageing.every((b) => Number(b.amount) === 0) ? (
            <EmptyState icon="glyph-Clock" title="Nothing outstanding" hint="Every issued invoice has been settled." />
          ) : (
            <HBarChart
              money
              bars={ageing
                .filter((b) => Number(b.amount) > 0)
                .map((b) => ({
                  label: b.label,
                  value: Number(b.amount),
                  tone: b.key === "current" ? "blue" : b.key === "d90plus" ? "red" : "amber",
                }))}
            />
          )}
        </Card>

        <Card>
          <SectionTitle title="Expenses by category" subtitle="Approved and paid" />
          {expenses.byCategory.length === 0 ? (
            <EmptyState icon="glyph-Receipt" title="No expenses recorded" hint="Spending appears here once it is approved." />
          ) : (
            <>
              <HBarChart
                money
                bars={expenses.byCategory.slice(0, 8).map((c) => ({ label: c.category, value: Number(c.amount) }))}
              />
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-body">
                <span className="font-semibold text-muted">Total</span>
                <span className="tnum font-bold text-ink">{exactMoney(expenses.total)}</span>
              </div>
              {Number(expenses.unpaid) > 0 && (
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-muted">Approved but not yet paid</span>
                  <Badge tone="warn">{exactMoney(expenses.unpaid)}</Badge>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function Figure({ label, value, tone }) {
  const toneClass = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "bad" ? "text-bad" : "text-ink";
  return (
    <div>
      <p className="text-caption font-medium text-muted">{label}</p>
      <p className={`tnum mt-1 text-sm font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}
