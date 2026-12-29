"use client";

import { Glyph } from "@/components/admin/Glyph";
import React from "react";
import { Badge, Card, DataTable, EmptyState, KpiRow, MiniStat } from "@/components/admin/ui";
import { exactMoney } from "@/lib/format";

/* The price list. Orders snapshot the price onto their own lines when they are
   taken in, so changing a price here never rewrites a ticket already raised. */

export default function LaundryPricesPanel({ prices }) {
  const columns = [
    {
      key: "name",
      label: "Item",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.name}</span>
          <span className="block text-xs text-muted">
            {row.code}
            {row.category && ` · ${row.category}`}
          </span>
        </div>
      ),
    },
    {
      key: "unitPrice",
      label: "Price",
      sortValue: (row) => Number(row.unitPrice),
      render: (row) => <span className="tnum text-xs font-semibold text-ink">{exactMoney(row.unitPrice)}</span>,
    },
    {
      key: "turnaroundHours",
      label: "Turnaround",
      sortValue: (row) => row.turnaroundHours,
      render: (row) => (
        <span className="text-xs text-muted">
          {row.turnaroundHours >= 24 ? `${Math.round(row.turnaroundHours / 24)} day${row.turnaroundHours >= 48 ? "s" : ""}` : `${row.turnaroundHours} hrs`}
        </span>
      ),
    },
    {
      key: "isActive",
      label: "",
      render: (row) => (row.isActive ? <Badge tone="ok">Active</Badge> : <Badge tone="slate">Inactive</Badge>),
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Items priced" value={prices.length} tone="slate" icon="glyph-Tags" />
        <MiniStat label="Active" value={prices.filter((p) => p.isActive).length} tone="ok" icon="glyph-CircleCheck" />
        <MiniStat
          label="Slowest turnaround"
          value={`${Math.round(Math.max(0, ...prices.map((p) => p.turnaroundHours)) / 24)}d`}
          tone="info"
          icon="glyph-Clock"
        />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Item pricing"
          rows={prices}
          columns={columns}
          searchable
          searchKeys={["name", "code", "category"]}
          searchPlaceholder="Item, code or category…"
          exportable
          pageSize={20}
          empty={<EmptyState icon="glyph-Tags" title="No prices set" hint="The seed provides a starting price list." />}
        />
      </Card>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        A ticket snapshots the price when it is taken in, so changing this list affects new orders only — laundry already
        in the wash keeps the price the resident was quoted. The price list itself is seeded and maintained in the database.
      </p>
    </>
  );
}
