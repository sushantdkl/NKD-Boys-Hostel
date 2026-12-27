import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import {
  getAccountsSummary,
  getExpenseSummary,
  getLedger,
  listVendors,
} from "@/lib/server/accounts/queries";
import { getAgeingBuckets, getBillingSummary, listDefaulters } from "@/lib/server/billing/queries";
import { contractedMonthly } from "@/lib/server/billing/recurring";
import AccountsOverview from "@/components/admin/accounts/AccountsOverview";
import LedgerPanel from "@/components/admin/accounts/LedgerPanel";
import VendorsPanel from "@/components/admin/accounts/VendorsPanel";
import OverduePanel from "@/components/admin/accounts/OverduePanel";

export const metadata = { title: "Accounts" };

export default async function AccountsPage({ searchParams }) {
  if (!(await can("accounts.ledger.view"))) {
    return <ModulePage href="/admin/accounts" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/accounts", params?.tab, "overview");

  return (
    <ModulePage
      href="/admin/accounts"
      subtitle="Every figure here is folded from real documents — receipts, invoices and paid expenses. Nothing is a stored running total."
      active={active}
    >
      {active === "overview" && <OverviewTab />}
      {active === "credit" && <SideTab side="credit" />}
      {active === "debit" && <SideTab side="debit" />}
      {active === "vendors" && <VendorsTab />}
      {active === "overdue" && <OverdueTab />}
    </ModulePage>
  );
}

async function OverviewTab() {
  const [summary, billing, expenses, ageing, contracted] = await Promise.all([
    getAccountsSummary({}),
    getBillingSummary(),
    getExpenseSummary({}),
    getAgeingBuckets(),
    contractedMonthly(),
  ]);
  return (
    <AccountsOverview
      summary={summary}
      billing={billing}
      expenses={expenses}
      ageing={ageing}
      contractedMonthly={contracted}
    />
  );
}

async function SideTab({ side }) {
  const ledger = await getLedger({});
  return <LedgerPanel side={side} ledger={ledger} />;
}

async function VendorsTab() {
  const vendors = await listVendors();
  return <VendorsPanel vendors={vendors} />;
}

async function OverdueTab() {
  const [ageing, defaulters] = await Promise.all([getAgeingBuckets(), listDefaulters()]);
  return <OverduePanel ageing={ageing} defaulters={defaulters} />;
}
