import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/lib/db";
import { listLaundry, listLaundryPrices } from "@/lib/server/operations/service";
import LaundryPanel from "@/components/admin/operations/LaundryPanel";
import LaundryPricesPanel from "@/components/admin/operations/LaundryPricesPanel";

export const metadata = { title: "Laundry" };

export default async function LaundryPage({ searchParams }) {
  if (!(await can("laundry.order.view"))) {
    return <ModulePage href="/admin/laundry" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/laundry", params?.tab, "orders");

  return (
    <ModulePage
      href="/admin/laundry"
      subtitle="Charges reach the resident's account through a real invoice, and an order can only be billed once."
      active={active}
    >
      {active === "orders" && <OrdersTab />}
      {active === "delivery" && <DeliveryTab />}
      {active === "pricing" && <PricingTab />}
    </ModulePage>
  );
}

async function laundryData() {
  const [orders, prices, residents] = await Promise.all([
    listLaundry({}),
    listLaundryPrices(),
    db.resident.findMany({
      where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
      orderBy: { fullName: "asc" },
      select: { id: true, code: true, fullName: true },
    }),
  ]);
  return { orders, prices, residents };
}

async function OrdersTab() {
  const { orders, prices, residents } = await laundryData();
  return <LaundryPanel orders={orders} prices={prices} residents={residents} view="all" />;
}

async function DeliveryTab() {
  const { orders, prices, residents } = await laundryData();
  return <LaundryPanel orders={orders} prices={prices} residents={residents} view="delivery" />;
}

async function PricingTab() {
  const prices = await listLaundryPrices();
  return <LaundryPricesPanel prices={prices} />;
}
