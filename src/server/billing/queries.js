import "server-only";
import { db } from "@/server/db";
import { add, compare, subtract, sum, ZERO } from "@/server/money";
import { OPEN_STATUSES } from "@/server/billing/invoices";

/* ==========================================================================
   BILLING & ACCOUNTS QUERIES

   Every figure here is folded from rows. There is not a single hard-coded
   aggregate: "collected this month" is the sum of the payments received in it,
   "outstanding" is the sum of open invoice balances, and the ageing buckets are
   those same balances sorted by how late they are.

   That is why the dashboard, the module screens and the reports can never
   disagree - there is only one way to compute each of them.
   ========================================================================== */

function startOfToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

const daysBetween = (from, to) => Math.floor((to.getTime() - from.getTime()) / 86400000);

function shapeInvoice(invoice) {
  return {
    id: invoice.id,
    number: invoice.number,
    status: invoice.status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    periodStart: invoice.periodStart,
    periodEnd: invoice.periodEnd,
    grandTotal: String(invoice.grandTotal),
    amountPaid: String(invoice.amountPaid),
    creditedAmount: String(invoice.creditedAmount),
    balance: String(invoice.balance),
    isCreditNote: Boolean(invoice.creditsInvoiceId),
    residentId: invoice.resident?.id ?? null,
    residentName: invoice.resident?.fullName ?? "—",
    residentCode: invoice.resident?.code ?? null,
    roomNumber: invoice.stay?.bedAssignments?.[0]?.bed.room.number ?? null,
    daysOverdue: Math.max(0, daysBetween(invoice.dueDate, startOfToday())),
    itemCount: invoice._count?.items ?? 0,
  };
}

const INVOICE_INCLUDE = {
  resident: { select: { id: true, code: true, fullName: true } },
  stay: {
    select: {
      bedAssignments: {
        where: { status: "ACTIVE" },
        select: { bed: { select: { label: true, room: { select: { number: true } } } } },
      },
    },
  },
  _count: { select: { items: true } },
};

/** Invoices still owing money. */
export async function listPendingInvoices() {
  const invoices = await db.invoice.findMany({
    where: { status: { in: OPEN_STATUSES } },
    orderBy: [{ dueDate: "asc" }],
    include: INVOICE_INCLUDE,
  });
  return invoices.map(shapeInvoice);
}

/** Settled invoices, plus drafts and voids for completeness. */
export async function listInvoices({ statuses } = {}) {
  const invoices = await db.invoice.findMany({
    where: statuses ? { status: { in: statuses } } : {},
    orderBy: [{ issueDate: "desc" }],
    include: INVOICE_INCLUDE,
  });
  return invoices.map(shapeInvoice);
}

/** One invoice in full, for the detail drawer. */
export async function getInvoiceDetail(invoiceId) {
  const invoice = await db.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      resident: { select: { id: true, code: true, fullName: true, phone: true } },
      stay: {
        select: {
          code: true,
          bedAssignments: {
            where: { status: "ACTIVE" },
            select: { bed: { select: { label: true, room: { select: { number: true } } } } },
          },
        },
      },
      allocations: {
        where: { payment: { status: "COMPLETED" } },
        include: {
          payment: {
            select: { id: true, receiptNumber: true, paidAt: true, mode: true, status: true },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      paymentPlan: { include: { installments: { orderBy: { sequence: "asc" } } } },
      issuedBy: { select: { fullName: true } },
      cancelledBy: { select: { fullName: true } },
      creditNotes: { select: { id: true, number: true, grandTotal: true } },
      creditsInvoice: { select: { id: true, number: true } },
    },
  });

  if (!invoice) return null;

  return {
    ...shapeInvoice(invoice),
    notes: invoice.notes,
    terms: invoice.terms,
    taxRate: String(invoice.taxRate),
    taxTotal: String(invoice.taxTotal),
    subtotal: String(invoice.subtotal),
    discountTotal: String(invoice.discountTotal),
    cancelReason: invoice.cancelReason,
    issuedByName: invoice.issuedBy?.fullName ?? null,
    cancelledByName: invoice.cancelledBy?.fullName ?? null,
    residentPhone: invoice.resident?.phone ?? null,
    stayCode: invoice.stay?.code ?? null,
    bedLabel: invoice.stay?.bedAssignments?.[0]?.bed.label ?? null,
    items: invoice.items.map((i) => ({
      id: i.id,
      chargeType: i.chargeType,
      description: i.description,
      quantity: String(i.quantity),
      unitPrice: String(i.unitPrice),
      discountAmount: String(i.discountAmount),
      lineTotal: String(i.lineTotal),
      taxable: i.taxable,
    })),
    payments: invoice.allocations.map((a) => ({
      allocationId: a.id,
      amount: String(a.amount),
      paymentId: a.payment.id,
      receiptNumber: a.payment.receiptNumber,
      paidAt: a.payment.paidAt,
      mode: a.payment.mode,
      status: a.payment.status,
    })),
    plan: invoice.paymentPlan
      ? {
          type: invoice.paymentPlan.type,
          status: invoice.paymentPlan.status,
          installments: invoice.paymentPlan.installments.map((i) => ({
            id: i.id,
            sequence: i.sequence,
            dueDate: i.dueDate,
            amount: String(i.amount),
            amountPaid: String(i.amountPaid),
            status: i.status,
            waiveReason: i.waiveReason,
          })),
        }
      : null,
    creditNotes: invoice.creditNotes.map((c) => ({
      id: c.id,
      number: c.number,
      amount: String(c.grandTotal),
    })),
    creditsInvoice: invoice.creditsInvoice,
  };
}

/** Receipts, newest first. */
export async function listPayments({ limit = 200 } = {}) {
  const payments = await db.payment.findMany({
    orderBy: { paidAt: "desc" },
    take: limit,
    include: {
      resident: { select: { id: true, code: true, fullName: true } },
      receivedBy: { select: { fullName: true } },
      allocations: { select: { amount: true, invoice: { select: { number: true } } } },
    },
  });

  return payments.map((p) => ({
    id: p.id,
    receiptNumber: p.receiptNumber,
    direction: p.direction,
    status: p.status,
    mode: p.mode,
    amount: String(p.amount),
    unallocatedAmount: String(p.unallocatedAmount),
    paidAt: p.paidAt,
    referenceNo: p.referenceNo,
    notes: p.notes,
    reversalReason: p.reversalReason,
    residentId: p.resident?.id ?? null,
    residentName: p.resident?.fullName ?? "—",
    residentCode: p.resident?.code ?? null,
    receivedById: p.receivedById,
    receivedByName: p.receivedBy?.fullName ?? null,
    appliedTo: p.status === "COMPLETED" ? p.allocations.map((a) => a.invoice.number) : [],
  }));
}

/** A resident's open invoices, for the payment form. */
export async function getResidentAccount(residentId) {
  const resident = await db.resident.findUnique({
    where: { id: residentId },
    select: { id: true, code: true, fullName: true, phone: true },
  });
  if (!resident) return null;

  const [openInvoices, payments, advances] = await Promise.all([
    db.invoice.findMany({
      where: { residentId, status: { in: OPEN_STATUSES } },
      orderBy: [{ dueDate: "asc" }],
      select: { id: true, number: true, dueDate: true, grandTotal: true, amountPaid: true, balance: true, status: true },
    }),
    db.payment.findMany({
      where: { residentId, status: "COMPLETED" },
      orderBy: { paidAt: "desc" },
      take: 20,
      select: { id: true, receiptNumber: true, amount: true, unallocatedAmount: true, paidAt: true, mode: true, direction: true },
    }),
    db.payment.aggregate({
      where: { residentId, status: "COMPLETED", direction: "INBOUND" },
      _sum: { unallocatedAmount: true },
    }),
  ]);

  const outstanding = openInvoices.length ? sum(openInvoices.map((i) => String(i.balance))) : ZERO;
  const credit = advances._sum.unallocatedAmount ?? ZERO;

  return {
    resident,
    outstanding,
    credit,
    openInvoices: openInvoices.map((i) => ({
      id: i.id,
      number: i.number,
      dueDate: i.dueDate,
      status: i.status,
      grandTotal: String(i.grandTotal),
      amountPaid: String(i.amountPaid),
      balance: String(i.balance),
    })),
    payments: payments.map((p) => ({
      id: p.id,
      receiptNumber: p.receiptNumber,
      amount: String(p.amount),
      unallocated: String(p.unallocatedAmount),
      paidAt: p.paidAt,
      mode: p.mode,
      direction: p.direction,
    })),
  };
}

/**
 * Headline billing figures for a month, all folded from rows.
 * `expected` is what has actually been invoiced for the period, not a forecast.
 */
export async function getBillingSummary({ monthStart } = {}) {
  const now = monthStart ?? startOfToday();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));

  const [periodInvoices, openInvoices, periodPayments, refunds] = await Promise.all([
    db.invoice.findMany({
      where: { issueDate: { gte: start, lte: end }, status: { notIn: ["DRAFT", "VOID", "CANCELLED"] } },
      select: { grandTotal: true, amountPaid: true, balance: true },
    }),
    db.invoice.findMany({
      where: { status: { in: OPEN_STATUSES } },
      select: { balance: true, dueDate: true },
    }),
    db.payment.findMany({
      where: { status: "COMPLETED", paidAt: { gte: start, lte: end } },
      select: { amount: true, direction: true, mode: true },
    }),
    db.refund.findMany({ where: { status: { in: ["REQUESTED", "APPROVED"] } }, select: { amount: true } }),
  ]);

  const invoiced = periodInvoices.length ? sum(periodInvoices.map((i) => String(i.grandTotal))) : ZERO;
  const collected = periodPayments
    .filter((p) => p.direction === "INBOUND")
    .reduce((total, p) => add(total, String(p.amount)), ZERO);
  const refunded = periodPayments
    .filter((p) => p.direction === "OUTBOUND")
    .reduce((total, p) => add(total, String(p.amount)), ZERO);

  const outstanding = openInvoices.length ? sum(openInvoices.map((i) => String(i.balance))) : ZERO;
  const today = startOfToday();
  const overdue = openInvoices
    .filter((i) => i.dueDate < today)
    .reduce((total, i) => add(total, String(i.balance)), ZERO);

  const byMode = {};
  for (const payment of periodPayments.filter((p) => p.direction === "INBOUND")) {
    byMode[payment.mode] = add(byMode[payment.mode] ?? ZERO, String(payment.amount));
  }

  return {
    periodStart: start,
    periodEnd: end,
    invoiced,
    collected,
    refunded,
    netCollected: subtract(collected, refunded),
    outstanding,
    overdue,
    remaining: subtract(invoiced, collected),
    collectionRate: Number(invoiced) > 0 ? (Number(collected) / Number(invoiced)) * 100 : 0,
    pendingRefunds: refunds.length ? sum(refunds.map((r) => String(r.amount))) : ZERO,
    byMode: Object.entries(byMode).map(([mode, amount]) => ({ mode, amount })),
  };
}

/** Ageing buckets, folded from open invoice balances. */
export async function getAgeingBuckets() {
  const invoices = await db.invoice.findMany({
    where: { status: { in: OPEN_STATUSES } },
    select: {
      id: true,
      number: true,
      dueDate: true,
      balance: true,
      resident: { select: { id: true, code: true, fullName: true } },
    },
  });

  const today = startOfToday();
  const defs = [
    { key: "current", label: "Not yet due", min: -Infinity, max: 0 },
    { key: "d1_30", label: "1-30 days", min: 1, max: 30 },
    { key: "d31_60", label: "31-60 days", min: 31, max: 60 },
    { key: "d61_90", label: "61-90 days", min: 61, max: 90 },
    { key: "d90plus", label: "Over 90 days", min: 91, max: Infinity },
  ];

  const buckets = defs.map((def) => ({ ...def, amount: ZERO, count: 0, invoices: [] }));

  for (const invoice of invoices) {
    const age = daysBetween(invoice.dueDate, today);
    const bucket = buckets.find((b) => age >= b.min && age <= b.max) ?? buckets[0];
    bucket.amount = add(bucket.amount, String(invoice.balance));
    bucket.count += 1;
    bucket.invoices.push({
      id: invoice.id,
      number: invoice.number,
      balance: String(invoice.balance),
      daysOverdue: Math.max(0, age),
      residentId: invoice.resident?.id ?? null,
      residentName: invoice.resident?.fullName ?? "—",
      residentCode: invoice.resident?.code ?? null,
    });
  }

  return buckets.map(({ min, max, ...rest }) => rest);
}

/** Residents owing money, worst first. */
export async function listDefaulters() {
  const invoices = await db.invoice.findMany({
    where: { status: { in: OPEN_STATUSES }, residentId: { not: null } },
    select: {
      balance: true,
      dueDate: true,
      resident: { select: { id: true, code: true, fullName: true, phone: true, status: true } },
    },
  });

  const today = startOfToday();
  const byResident = new Map();

  for (const invoice of invoices) {
    const key = invoice.resident.id;
    const entry = byResident.get(key) ?? {
      residentId: key,
      residentCode: invoice.resident.code,
      residentName: invoice.resident.fullName,
      residentPhone: invoice.resident.phone,
      residentStatus: invoice.resident.status,
      outstanding: ZERO,
      invoiceCount: 0,
      oldestDue: invoice.dueDate,
    };
    entry.outstanding = add(entry.outstanding, String(invoice.balance));
    entry.invoiceCount += 1;
    if (invoice.dueDate < entry.oldestDue) entry.oldestDue = invoice.dueDate;
    byResident.set(key, entry);
  }

  return [...byResident.values()]
    .map((entry) => ({ ...entry, daysOverdue: Math.max(0, daysBetween(entry.oldestDue, today)) }))
    .filter((entry) => compare(entry.outstanding, ZERO) > 0)
    .sort((a, b) => Number(b.outstanding) - Number(a.outstanding));
}

/** Refund requests awaiting a decision, and recent history. */
export async function listRefunds() {
  const refunds = await db.refund.findMany({
    orderBy: [{ status: "asc" }, { requestedAt: "desc" }],
    include: {
      resident: { select: { id: true, code: true, fullName: true } },
      requestedBy: { select: { fullName: true } },
      approvedBy: { select: { fullName: true } },
    },
  });

  return refunds.map((r) => ({
    id: r.id,
    refundNumber: r.refundNumber,
    status: r.status,
    mode: r.mode,
    amount: String(r.amount),
    reason: r.reason,
    requestedAt: r.requestedAt,
    processedAt: r.processedAt,
    residentId: r.resident?.id ?? null,
    residentName: r.resident?.fullName ?? "—",
    residentCode: r.resident?.code ?? null,
    requestedById: r.requestedById,
    requestedByName: r.requestedBy?.fullName ?? null,
    approvedByName: r.approvedBy?.fullName ?? null,
  }));
}
