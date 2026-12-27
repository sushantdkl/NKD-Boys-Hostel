"use client";

import React, { useState } from "react";
import {
  Badge,
  Card,
  DataTable,
  DetailList,
  Drawer,
  EmptyState,
  KpiRow,
  MiniStat,
} from "@/components/admin/ui";
import { exactMoney, fmtDate, money } from "@/lib/format";

/* Credit and debit sides of the ledger. Both are folds over real documents, so
   a row here always corresponds to a receipt or a paid expense you can open. */

const KIND_TONE = { PAYMENT: "ok", REFUND: "bad", EXPENSE: "violet" };
const KIND_LABEL = { PAYMENT: "Receipt", REFUND: "Refund", EXPENSE: "Expense" };

export default function LedgerPanel({ side, ledger }) {
  const [selected, setSelected] = useState(null);

  const isCredit = side === "credit";
  const rows = isCredit ? ledger.credit : ledger.debit;
  const total = isCredit ? ledger.totalCredit : ledger.totalDebit;

  const columns = [
    {
      key: "date",
      label: "Date",
      sortValue: (row) => new Date(row.date).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(toIso(row.date))}</span>,
    },
    {
      key: "reference",
      label: "Reference",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.reference}</span>
          <Badge tone={KIND_TONE[row.kind]} className="ml-2">
            {KIND_LABEL[row.kind]}
          </Badge>
        </div>
      ),
    },
    {
      key: "party",
      label: isCredit ? "From" : "To",
      render: (row) => (
        <div>
          <span className="block truncate font-medium text-ink">{row.party}</span>
          <span className="block text-xs text-muted">{row.partyCode ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "description",
      label: "Detail",
      render: (row) => (
        <span className="block max-w-[260px] truncate text-xs text-muted" title={row.description}>
          {row.description}
        </span>
      ),
    },
    { key: "mode", label: "Method", render: (row) => <span className="text-xs">{String(row.mode).toLowerCase()}</span> },
    {
      key: "amount",
      label: "Amount",
      sortValue: (row) => Number(row.amount),
      render: (row) => (
        <span className={`tnum text-xs font-semibold ${isCredit ? "text-ok" : "text-bad"}`}>
          {isCredit ? "" : "− "}
          {exactMoney(row.amount)}
        </span>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat
          label={isCredit ? "Total received" : "Total paid out"}
          value={money(total, { compact: true })}
          tone={isCredit ? "ok" : "bad"}
          icon={isCredit ? "fa-arrow-down" : "fa-arrow-up"}
        />
        <MiniStat label="Transactions" value={rows.length} tone="slate" icon="fa-list" />
        <MiniStat
          label="Net position"
          value={money(ledger.net, { compact: true })}
          tone={Number(ledger.net) >= 0 ? "ok" : "bad"}
          icon="fa-scale-balanced"
        />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title={isCredit ? "Credit — money in" : "Debit — money out"}
          rows={rows}
          columns={columns}
          searchable
          searchKeys={["reference", "party", "description"]}
          searchPlaceholder="Reference, party or detail…"
          exportable
          showPageSize
          pageSize={25}
          initialSort={{ key: "date", dir: "desc" }}
          onRowClick={setSelected}
          empty={
            <EmptyState
              icon={isCredit ? "fa-arrow-down" : "fa-arrow-up"}
              title={isCredit ? "No money received yet" : "No money paid out yet"}
              hint={
                isCredit
                  ? "Receipts appear here as payments are recorded."
                  : "Refunds and paid expenses appear here."
              }
            />
          }
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.reference}
        subtitle={selected ? KIND_LABEL[selected.kind] : undefined}
        width="max-w-md"
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-surface-2 p-4 text-center">
              <p className="text-[0.625rem] font-bold uppercase tracking-wider text-muted">
                {isCredit ? "Received" : "Paid out"}
              </p>
              <p className={`tnum mt-1 text-2xl font-bold ${isCredit ? "text-ok" : "text-bad"}`}>
                {exactMoney(selected.amount)}
              </p>
            </div>
            <DetailList
              cols={1}
              items={[
                { label: "Date", value: fmtDate(toIso(selected.date)) },
                { label: isCredit ? "From" : "To", value: selected.party },
                { label: "Method", value: String(selected.mode).toLowerCase() },
                { label: "Detail", value: selected.description },
              ]}
            />
          </div>
        )}
      </Drawer>
    </>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
