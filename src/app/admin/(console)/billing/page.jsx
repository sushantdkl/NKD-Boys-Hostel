import React from "react";
import { can } from "@/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/server/db";
import {
  getAgeingBuckets,
  getBillingSummary,
  listInvoices,
  listPayments,
  listPendingInvoices,
  listRefunds,
} from "@/server/billing/queries";
import { listExpenses } from "@/server/accounts/queries";
import { contractedMonthly } from "@/server/billing/recurring";
import InvoicesPanel from "@/components/admin/billing/InvoicesPanel";
import PaymentsPanel from "@/components/admin/billing/PaymentsPanel";
import ExpensesPanel from "@/components/admin/billing/ExpensesPanel";
import TaxPanel from "@/components/admin/billing/TaxPanel";

export const metadata = { title: "Billing & Invoicing" };

export default async function BillingPage({ searchParams }) {
  if (!(await can("billing.invoice.view"))) {
    return <ModulePage href="/admin/billing" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/billing", params?.tab, "pending");

  if ((active === "payments" && !(await can("billing.payment.view"))) ||
      (active === "expenses" && !(await can("accounts.expense.view")))) {
    return <ModulePage href="/admin/billing" denied />;
  }

  return (
    <ModulePage
      href="/admin/billing"
      subtitle="Issue invoices, record payments and track expenses."
      active={active}
    >
      {active === "pending" && <PendingTab />}
      {active === "paid" && <PaidTab />}
      {active === "payments" && <PaymentsTab />}
      {active === "expenses" && <ExpensesTab />}
      {active === "tax" && <TaxTab />}
    </ModulePage>
  );
}

/** Residents who can be billed or take a payment. */
async function billableResidents() {
  const residents = await db.resident.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE_PERIOD", "CHECKED_OUT"] } },
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    select: {
      id: true,
      code: true,
      fullName: true,
      status: true,
      stays: {
        where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
        take: 1,
        select: { id: true, code: true, monthlyRent: true },
      },
    },
  });

  return residents.map((r) => ({
    id: r.id,
    code: r.code,
    fullName: r.fullName,
    status: r.status,
    stayId: r.stays[0]?.id ?? null,
    monthlyRent: r.stays[0] ? String(r.stays[0].monthlyRent) : null,
  }));
}

async function PendingTab() {
  const [invoices, summary, ageing, residents, contracted] = await Promise.all([
    listPendingInvoices(),
    getBillingSummary(),
    getAgeingBuckets(),
    billableResidents(),
    contractedMonthly(),
  ]);

  return (
    <InvoicesPanel
      title="Pending bills"
      invoices={invoices}
      summary={summary}
      ageing={ageing}
      residents={residents}
      contractedMonthly={contracted}
      showRunBilling
    />
  );
}

async function PaidTab() {
  const [invoices, summary, residents] = await Promise.all([
    listInvoices({ statuses: ["PAID", "VOID", "CANCELLED", "DRAFT"] }),
    getBillingSummary(),
    billableResidents(),
  ]);

  return <InvoicesPanel title="Settled, draft and void" invoices={invoices} summary={summary} residents={residents} />;
}

async function PaymentsTab() {
  const [payments, refunds, residents, summary] = await Promise.all([
    listPayments(),
    listRefunds(),
    billableResidents(),
    getBillingSummary(),
  ]);
  return <PaymentsPanel payments={payments} refunds={refunds} residents={residents} summary={summary} />;
}

async function ExpensesTab() {
  const [expenses, vendors] = await Promise.all([
    listExpenses(),
    db.vendor.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
  ]);
  return <ExpensesPanel expenses={expenses} vendors={vendors} />;
}

async function TaxTab() {
  const [org, settings] = await Promise.all([
    db.organization.findFirst({
      select: { name: true, legalName: true, panNo: true, vatNo: true, regNo: true, currency: true, vatRate: true },
    }),
    (await can("settings.setting.view")) ? db.setting.findMany({
      where: { isSecret: false, category: { in: ["Billing", "General"] } },
      orderBy: [{ category: "asc" }, { key: "asc" }],
      select: { key: true, value: true, valueType: true, label: true, category: true },
    }) : [],
  ]);

  return (
    <TaxPanel
      organization={
        org
          ? { ...org, vatRate: String(org.vatRate) }
          : null
      }
      settings={settings}
    />
  );
}
