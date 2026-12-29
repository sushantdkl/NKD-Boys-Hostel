"use client";

import { Glyph } from "@/components/admin/Glyph";
import React from "react";
import { Badge, Card, DataTable, EmptyState, KpiRow, MiniStat, Progress } from "@/components/admin/ui";
import { exactMoney, fmtDate, num } from "@/lib/format";

/* Read-only view of kitchen consumables. Movements are recorded through the
   Inventory module, which owns the stock ledger — duplicating that here would
   give two ways to change the same number. */

export default function KitchenStockPanel({ stock }) {
  const low = stock.filter((s) => s.belowReorder);

  const columns = [
    {
      key: "name",
      label: "Item",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.name}</span>
          <span className="block text-xs text-muted">
            {row.code} · {row.category}
          </span>
        </div>
      ),
    },
    {
      key: "quantityOnHand",
      label: "On hand",
      sortValue: (row) => Number(row.quantityOnHand),
      render: (row) => (
        <span className={`tnum text-xs font-semibold ${row.belowReorder ? "text-bad" : "text-ink"}`}>
          {num(Number(row.quantityOnHand), 0)} {row.unit}
        </span>
      ),
    },
    {
      key: "reorderLevel",
      label: "Reorder at",
      render: (row) => (
        <div className="min-w-[110px]">
          <Progress
            value={
              Number(row.reorderLevel) > 0
                ? Math.min(100, (Number(row.quantityOnHand) / (Number(row.reorderLevel) * 2)) * 100)
                : 100
            }
            size="sm"
            tone={row.belowReorder ? "bad" : "ok"}
            right={`${num(Number(row.reorderLevel), 0)} ${row.unit}`}
          />
        </div>
      ),
    },
    {
      key: "lastUnitCost",
      label: "Last cost",
      render: (row) => (
        <span className="tnum text-xs text-muted">{row.lastUnitCost ? exactMoney(row.lastUnitCost) : "—"}</span>
      ),
    },
    {
      key: "lastMovementAt",
      label: "Last movement",
      sortValue: (row) => (row.lastMovementAt ? new Date(row.lastMovementAt).getTime() : 0),
      render: (row) =>
        row.lastMovementAt ? (
          <div>
            <span className="block text-xs">{fmtDate(toIso(row.lastMovementAt))}</span>
            <span className="block text-caption text-muted">
              {row.lastMovementType?.toLowerCase().replace(/_/g, " ")}
            </span>
          </div>
        ) : (
          <span className="text-xs text-faint">Never</span>
        ),
    },
    {
      key: "status",
      label: "",
      render: (row) => (row.belowReorder ? <Badge tone="bad">Reorder</Badge> : <Badge tone="ok">Stocked</Badge>),
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Kitchen items" value={stock.length} tone="slate" icon="glyph-Boxes" />
        <MiniStat label="Below reorder level" value={low.length} tone={low.length ? "bad" : "ok"} icon="glyph-TriangleAlert" />
        <MiniStat
          label="Never moved"
          value={stock.filter((s) => !s.lastMovementAt).length}
          tone="slate"
          icon="glyph-History"
        />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Kitchen stock"
          rows={stock}
          columns={columns}
          searchable
          searchKeys={["name", "code", "category"]}
          searchPlaceholder="Item, code or category…"
          exportable
          pageSize={20}
          initialSort={{ key: "quantityOnHand", dir: "asc" }}
          empty={
            <EmptyState
              icon="glyph-Boxes"
              title="No kitchen items configured"
              hint="Consumables marked as kitchen items appear here with their stock levels."
            />
          }
        />
      </Card>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        Stock levels are read-only here. Receiving, issuing and adjusting stock happens in Inventory &amp; Assets, which
        owns the movement ledger — having two places to change the same number is how stock counts start disagreeing.
      </p>
    </>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
