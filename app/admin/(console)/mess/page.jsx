import React from "react";
import { can } from "@/lib/server/auth";
import { Card, EmptyState } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/lib/db";
import {
  getMealCounts,
  getMenuWeek,
  getMessSummary,
  listKitchenStock,
  listMealPlansWithUsage,
  listSubscriptions,
} from "@/lib/server/mess/queries";
import MenuPlanner from "@/components/admin/mess/MenuPlanner";
import MealCountsPanel from "@/components/admin/mess/MealCountsPanel";
import KitchenStockPanel from "@/components/admin/mess/KitchenStockPanel";
import MealPlansPanel from "@/components/admin/mess/MealPlansPanel";

export const metadata = { title: "Mess & Kitchen" };

export default async function MessPage({ searchParams }) {
  if (!(await can("mess.plan.view"))) {
    return <ModulePage href="/admin/mess" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/mess", params?.tab, "menu");

  return (
    <ModulePage
      href="/admin/mess"
      subtitle="Meal counts are derived from live subscriptions, minus opt-outs and anyone away on leave — never a number typed in by hand."
      active={active}
    >
      {active === "menu" && <MenuTab />}
      {active === "counts" && <CountsTab />}
      {active === "stock" && <StockTab />}
      {active === "kot" && <SubscriptionsTab />}
      {active === "purchases" && <PurchasesTab />}
    </ModulePage>
  );
}

async function MenuTab() {
  const [week, summary] = await Promise.all([getMenuWeek({}), getMessSummary()]);
  return <MenuPlanner week={week} summary={summary} />;
}

async function CountsTab() {
  const [counts, summary] = await Promise.all([getMealCounts({}), getMessSummary()]);
  return <MealCountsPanel counts={counts} summary={summary} />;
}

async function StockTab() {
  const stock = await listKitchenStock();
  return <KitchenStockPanel stock={stock} />;
}

/* The nav calls this tab "Kitchen Orders". Meal plans and who is on them is the
   honest content for it today: an order-ticket flow needs a kitchen display and
   a service window that this property does not run. */
async function SubscriptionsTab() {
  const [plans, subscriptions, residents] = await Promise.all([
    listMealPlansWithUsage(),
    listSubscriptions(),
    db.resident.findMany({
      where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
      orderBy: { fullName: "asc" },
      select: { id: true, code: true, fullName: true },
    }),
  ]);
  return <MealPlansPanel plans={plans} subscriptions={subscriptions} residents={residents} />;
}

function PurchasesTab() {
  return (
    <Card>
      <EmptyState
        icon="fa-cart-shopping"
        title="Kitchen purchasing lives with Inventory"
        hint="Buying for the kitchen is the same purchase-order flow as the rest of the property, so it is built once in Inventory & Assets rather than duplicated here. Stock levels for kitchen consumables are on the Kitchen Stock tab."
      />
    </Card>
  );
}
