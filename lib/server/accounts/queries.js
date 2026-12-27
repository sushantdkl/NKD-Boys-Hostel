import "server-only";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/server/audit";
import { nextNumber, SequenceKey } from "@/lib/server/numbering";
import { notFound, ruleViolation } from "@/lib/server/result";
import { add, subtract, sum, ZERO } from "@/lib/server/money";

/* ==========================================================================
   ACCOUNTS

   The ledger is a fold over two real sources: money in (Payment, INBOUND) and
   money out (Payment OUTBOUND for refunds, plus paid Expenses). Nothing here is
   a stored running total, so the ledger cannot drift from the documents that
   produced it.
   ========================================================================== */

function startOfToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Credit and debit entries over a date range, newest first. */
export async function getLedger({ from, to } = {}) {
  const range = from || to ? { gte: from ?? undefined, lte: to ?? undefined } : undefined;

  const [payments, expenses] = await Promise.all([
    db.payment.findMany({
      where: { status: "COMPLETED", ...(range ? { paidAt: range } : {}) },
      orderBy: { paidAt: "desc" },
      include: {
        resident: { select: { code: true, fullName: true } },
        allocations: { select: { invoice: { select: { number: true } } } },
      },
    }),
    db.expense.findMany({
      where: { status: "PAID", ...(range ? { paidAt: range } : {}) },
      orderBy: { paidAt: "desc" },
      include: { vendor: { select: { name: true, code: true } } },
    }),
  ]);

  const credit = payments
    .filter((p) => p.direction === "INBOUND")
    .map((p) => ({
      id: p.id,
      kind: "PAYMENT",
      date: p.paidAt,
      reference: p.receiptNumber,
      party: p.resident?.fullName ?? "—",
      partyCode: p.resident?.code ?? null,
      description: p.allocations.length
        ? `Against ${p.allocations.map((a) => a.invoice.number).join(", ")}`
        : "Unallocated receipt",
      mode: p.mode,
      amount: String(p.amount),
    }));

  const debit = [
    ...payments
      .filter((p) => p.direction === "OUTBOUND")
      .map((p) => ({
        id: p.id,
        kind: "REFUND",
        date: p.paidAt,
        reference: p.receiptNumber,
        party: p.resident?.fullName ?? "—",
        partyCode: p.resident?.code ?? null,
        description: p.notes ?? "Refund",
        mode: p.mode,
        amount: String(p.amount),
      })),
    ...expenses.map((e) => ({
      id: e.id,
      kind: "EXPENSE",
      date: e.paidAt ?? e.expenseDate,
      reference: e.code,
      party: e.vendor?.name ?? "—",
      partyCode: e.vendor?.code ?? null,
      description: `${e.category} · ${e.description}`,
      mode: e.paymentMode ?? "OTHER",
      amount: String(e.totalAmount),
    })),
  ].sort((a, b) => b.date - a.date);

  const totalCredit = credit.length ? sum(credit.map((c) => c.amount)) : ZERO;
  const totalDebit = debit.length ? sum(debit.map((d) => d.amount)) : ZERO;

  return { credit, debit, totalCredit, totalDebit, net: subtract(totalCredit, totalDebit) };
}

/** Vendors with what is still owed to each. */
export async function listVendors() {
  const vendors = await db.vendor.findMany({
    orderBy: { name: "asc" },
    include: {
      expenses: {
        where: { status: { in: ["APPROVED", "PENDING_APPROVAL"] } },
        select: { totalAmount: true },
      },
      purchaseOrders: {
        where: { settlementStatus: { in: ["UNPAID", "PARTIAL"] }, status: { not: "CANCELLED" } },
        select: { grandTotal: true, amountPaid: true },
      },
      _count: { select: { expenses: true, purchaseOrders: true } },
    },
  });

  return vendors.map((v) => {
    const unpaidExpenses = v.expenses.length ? sum(v.expenses.map((e) => String(e.totalAmount))) : ZERO;
    const unpaidOrders = v.purchaseOrders.reduce(
      (total, po) => add(total, subtract(String(po.grandTotal), String(po.amountPaid))),
      ZERO
    );
    return {
      id: v.id,
      code: v.code,
      name: v.name,
      category: v.category,
      contactPerson: v.contactPerson,
      phone: v.phone,
      email: v.email,
      panNo: v.panNo,
      isVatRegistered: v.isVatRegistered,
      creditDays: v.creditDays,
      isActive: v.isActive,
      outstanding: add(unpaidExpenses, unpaidOrders),
      expenseCount: v._count.expenses,
      orderCount: v._count.purchaseOrders,
    };
  });
}

/** Expenses, with optional status filter. */
export async function listExpenses({ status } = {}) {
  const expenses = await db.expense.findMany({
    where: status ? { status } : {},
    orderBy: { expenseDate: "desc" },
    include: {
      vendor: { select: { id: true, name: true, code: true } },
      createdBy: { select: { fullName: true } },
      approvedBy: { select: { fullName: true } },
    },
  });

  return expenses.map((e) => ({
    id: e.id,
    code: e.code,
    status: e.status,
    category: e.category,
    description: e.description,
    amount: String(e.amount),
    taxAmount: String(e.taxAmount),
    totalAmount: String(e.totalAmount),
    expenseDate: e.expenseDate,
    paidAt: e.paidAt,
    paymentMode: e.paymentMode,
    referenceNo: e.referenceNo,
    notes: e.notes,
    vendorId: e.vendor?.id ?? null,
    vendorName: e.vendor?.name ?? "—",
    createdByName: e.createdBy?.fullName ?? null,
    approvedByName: e.approvedBy?.fullName ?? null,
  }));
}

/** Expense totals by category for the period. */
export async function getExpenseSummary({ from, to } = {}) {
  const expenses = await db.expense.findMany({
    where: {
      status: { in: ["APPROVED", "PAID"] },
      ...(from || to ? { expenseDate: { gte: from ?? undefined, lte: to ?? undefined } } : {}),
    },
    select: { category: true, totalAmount: true, status: true },
  });

  const byCategory = new Map();
  for (const expense of expenses) {
    byCategory.set(expense.category, add(byCategory.get(expense.category) ?? ZERO, String(expense.totalAmount)));
  }

  const total = expenses.length ? sum(expenses.map((e) => String(e.totalAmount))) : ZERO;
  const unpaid = expenses
    .filter((e) => e.status === "APPROVED")
    .reduce((t, e) => add(t, String(e.totalAmount)), ZERO);

  return {
    total,
    unpaid,
    byCategory: [...byCategory.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => Number(b.amount) - Number(a.amount)),
  };
}

/* --------------------------------------------------------------------------
   Mutations
   -------------------------------------------------------------------------- */

export async function createExpense(input, session) {
  const organizationId = session.user.organizationId;

  return db.$transaction(async (tx) => {
    const code = await nextNumber(tx, { organizationId, key: SequenceKey.EXPENSE });
    const totalAmount = add(input.amount, input.taxAmount);

    const expense = await tx.expense.create({
      data: {
        code,
        vendorId: input.vendorId ?? null,
        status: "PENDING_APPROVAL",
        category: input.category,
        description: input.description,
        amount: input.amount,
        taxAmount: input.taxAmount,
        totalAmount,
        expenseDate: input.expenseDate,
        notes: input.notes ?? null,
        invoiceFileId: input.invoiceFileId ?? null,
        createdById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Expense",
      entityId: expense.id,
      summary: `Recorded expense ${code}: ${input.description} for Rs. ${totalAmount}`,
      metadata: { category: input.category, totalAmount },
    });

    return expense;
  });
}

export async function decideExpense(input, session) {
  return db.$transaction(async (tx) => {
    const expense = await tx.expense.findUnique({ where: { id: input.expenseId } });
    if (!expense) throw notFound("Expense");
    if (expense.status !== "PENDING_APPROVAL") {
      throw ruleViolation(`Expense ${expense.code} is already ${expense.status.toLowerCase().replace(/_/g, " ")}.`);
    }

    const updated = await tx.expense.update({
      where: { id: expense.id },
      data: {
        status: input.decision === "APPROVED" ? "APPROVED" : "REJECTED",
        approvedAt: new Date(),
        approvedById: session.user.id,
        notes: input.reason ? `${expense.notes ?? ""}\n${input.reason}`.trim() : expense.notes,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "Expense",
      entityId: expense.id,
      summary: `${input.decision === "APPROVED" ? "Approved" : "Rejected"} expense ${expense.code} (Rs. ${String(
        expense.totalAmount
      )})`,
      metadata: { reason: input.reason ?? null },
    });

    return updated;
  });
}

export async function payExpense(input, session) {
  return db.$transaction(async (tx) => {
    const expense = await tx.expense.findUnique({ where: { id: input.expenseId } });
    if (!expense) throw notFound("Expense");
    if (expense.status === "PAID") throw ruleViolation(`Expense ${expense.code} has already been paid.`);
    if (expense.status !== "APPROVED") {
      throw ruleViolation(`Expense ${expense.code} must be approved before it can be paid.`);
    }

    const paid = await tx.expense.update({
      where: { id: expense.id },
      data: {
        status: "PAID",
        paidAt: input.paidAt,
        paymentMode: input.paymentMode,
        referenceNo: input.referenceNo ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "PAYMENT",
      entity: "Expense",
      entityId: expense.id,
      summary: `Paid expense ${expense.code} of Rs. ${String(expense.totalAmount)} by ${input.paymentMode.toLowerCase()}`,
      metadata: { referenceNo: input.referenceNo ?? null },
    });

    return paid;
  });
}

export async function createVendor(input, session) {
  const organizationId = session.user.organizationId;

  const existing = await db.vendor.findUnique({
    where: { organizationId_code: { organizationId, code: input.code } },
  });
  if (existing) throw ruleViolation(`A vendor with code ${input.code} already exists.`);

  return db.$transaction(async (tx) => {
    const vendor = await tx.vendor.create({
      data: {
        organizationId,
        name: input.name,
        code: input.code,
        category: input.category ?? null,
        contactPerson: input.contactPerson ?? null,
        phone: input.phone ?? null,
        email: input.email ?? null,
        panNo: input.panNo ?? null,
        isVatRegistered: input.isVatRegistered,
        creditDays: input.creditDays,
        notes: input.notes ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Vendor",
      entityId: vendor.id,
      summary: `Added vendor ${vendor.name} (${vendor.code})`,
    });

    return vendor;
  });
}

/** Overall accounts position, folded from documents. */
export async function getAccountsSummary({ from, to } = {}) {
  const [ledger, expenseSummary, openInvoices] = await Promise.all([
    getLedger({ from, to }),
    getExpenseSummary({ from, to }),
    db.invoice.findMany({
      where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
      select: { balance: true, dueDate: true },
    }),
  ]);

  const today = startOfToday();
  const expected = openInvoices.length ? sum(openInvoices.map((i) => String(i.balance))) : ZERO;
  const overdue = openInvoices
    .filter((i) => i.dueDate < today)
    .reduce((total, i) => add(total, String(i.balance)), ZERO);

  return {
    collected: ledger.totalCredit,
    paidOut: ledger.totalDebit,
    net: ledger.net,
    expectedCollection: expected,
    overdue,
    remaining: expected,
    expenses: expenseSummary,
    creditCount: ledger.credit.length,
    debitCount: ledger.debit.length,
  };
}
