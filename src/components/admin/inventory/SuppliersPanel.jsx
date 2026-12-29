"use client";

import { Glyph } from "@/components/admin/Glyph";
import React from "react";
import { Badge, Card, DataTable, EmptyState, KpiRow, MiniStat } from "@/components/admin/ui";
import { exactMoney, money } from "@/lib/format";

/* Suppliers, read-only here. Creating and editing vendors lives in Accounts,
   which owns the vendor record and its balances — one place to change them. */

export default function SuppliersPanel({ vendors }) {
  const owing = vendors.filter((v) => Number(v.outstanding) > 0);
  const totalOwed = vendors.reduce((t, v) => t + Number(v.outstanding), 0);

  const columns = [
    {
      key: "name",
      label: "Supplier",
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
      key: "contactPerson",
      label: "Contact",
      render: (row) => (
        <div>
          <span className="block text-xs text-ink">{row.contactPerson ?? "—"}</span>
          <span className="block text-xs text-muted">{row.phone ?? row.email ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "panNo",
      label: "PAN",
      render: (row) => (
        <div>
          <span className="tnum block text-xs">{row.panNo ?? "—"}</span>
          {row.isVatRegistered && <Badge tone="info">VAT</Badge>}
        </div>
      ),
    },
    {
      key: "orderCount",
      label: "Orders",
      render: (row) => <span className="tnum text-xs text-muted">{row.orderCount}</span>,
    },
    {
      key: "outstanding",
      label: "Owed",
      sortValue: (row) => Number(row.outstanding),
      render: (row) =>
        Number(row.outstanding) > 0 ? (
          <span className="tnum text-xs font-semibold text-bad">{exactMoney(row.outstanding)}</span>
        ) : (
          <span className="text-xs text-muted">Settled</span>
        ),
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Suppliers" value={vendors.length} tone="slate" icon="glyph-Truck" />
        <MiniStat label="With balances" value={owing.length} tone={owing.length ? "warn" : "ok"} icon="glyph-FileText" />
        <MiniStat label="Total owed" value={money(totalOwed.toFixed(2), { compact: true })} tone={totalOwed > 0 ? "bad" : "ok"} icon="glyph-HandCoins" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Suppliers"
          rows={vendors}
          columns={columns}
          searchable
          searchKeys={["name", "code", "category", "contactPerson", "panNo"]}
          searchPlaceholder="Name, code, category or PAN…"
          exportable
          pageSize={20}
          initialSort={{ key: "outstanding", dir: "desc" }}
          empty={
            <EmptyState
              icon="glyph-Truck"
              title="No suppliers yet"
              hint="Suppliers are added under Accounts, where their balances and payment terms live."
            />
          }
        />
      </Card>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        Adding and editing suppliers happens under <strong className="text-ink">Accounts → Vendors</strong>, which owns
        the record and its balances. This view is here so purchasing can see who it is buying from without leaving the
        module.
      </p>
    </>
  );
}
