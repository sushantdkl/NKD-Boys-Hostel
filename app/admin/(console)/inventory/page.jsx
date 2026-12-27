import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/lib/db";
import {
  getInventorySummary,
  listAssets,
  listDamageReports,
  listPurchaseOrders,
  listStock,
} from "@/lib/server/inventory/service";
import { listVendors } from "@/lib/server/accounts/queries";
import StockPanel from "@/components/admin/inventory/StockPanel";
import AssetsPanel from "@/components/admin/inventory/AssetsPanel";
import PurchaseOrdersPanel from "@/components/admin/inventory/PurchaseOrdersPanel";
import SuppliersPanel from "@/components/admin/inventory/SuppliersPanel";

export const metadata = { title: "Inventory & Assets" };

export default async function InventoryPage({ searchParams }) {
  if (!(await can("inventory.stock.view"))) {
    return <ModulePage href="/admin/inventory" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/inventory", params?.tab, "stock");

  return (
    <ModulePage
      href="/admin/inventory"
      subtitle="Stock moves through a ledger; assets are tracked one by one. Damage never deletes an asset — it changes its state and keeps its history."
      active={active}
    >
      {active === "stock" && <StockTab />}
      {active === "furniture" && <AssetsTab />}
      {active === "suppliers" && <SuppliersTab />}
      {active === "orders" && <OrdersTab />}
    </ModulePage>
  );
}

async function StockTab() {
  const [stock, summary] = await Promise.all([listStock({}), getInventorySummary()]);
  return <StockPanel stock={stock} summary={summary} />;
}

async function AssetsTab() {
  const [assets, damage, summary, categories, rooms] = await Promise.all([
    listAssets({}),
    listDamageReports({}),
    getInventorySummary(),
    db.assetCategory.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
    db.room.findMany({
      where: { archivedAt: null, status: "ACTIVE" },
      orderBy: { number: "asc" },
      select: { id: true, number: true, beds: { where: { archivedAt: null }, select: { id: true, label: true } } },
    }),
  ]);

  const residents = await db.resident.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
    orderBy: { fullName: "asc" },
    select: { id: true, code: true, fullName: true },
  });

  return (
    <AssetsPanel
      assets={assets}
      damage={damage}
      summary={summary}
      categories={categories}
      rooms={rooms}
      residents={residents}
    />
  );
}

async function OrdersTab() {
  const [orders, vendors, stock, categories] = await Promise.all([
    listPurchaseOrders(),
    db.vendor.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    listStock({}),
    db.assetCategory.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return <PurchaseOrdersPanel orders={orders} vendors={vendors} stock={stock} categories={categories} />;
}

async function SuppliersTab() {
  const vendors = await listVendors();
  return <SuppliersPanel vendors={vendors} />;
}
