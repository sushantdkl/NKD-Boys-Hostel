import "server-only";
import { financeCommand } from "./commands";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { conflict, notFound, ruleViolation } from "@/server/result";
import { add, compare, isPositive, subtract, sum, ZERO } from "@/server/money";
import { OPEN_STATUSES, refreshInvoiceTotals } from "@/server/billing/invoices";

/* ==========================================================================
   PAYMENTS

   A receipt is a financial document. Once issued it is never edited: it is
   REVERSED, which leaves both the original and the reversal on the record.

   Invoice.amountPaid is never incremented in place. It is recomputed from the
   PaymentAllocation ledger inside the same transaction as the allocation that
   changed it. Reversal preserves allocation history and excludes the reversed
   receipt from every current balance.

   Overpayment is not an error. Money received beyond what is owed sits on the
   payment as `unallocatedAmount` - resident credit - rather than being refused
   at the counter or silently invented into a debt that does not exist.
   ========================================================================== */

/**
 * Records money received and applies it to invoices.
 *
 * With no explicit allocations, the money is applied oldest-due-first, which is
 * the convention residents expect and keeps the ageing buckets honest.
 */
export async function recordPayment(input, session) {
  const organizationId = session.user.organizationId;

  return financeCommand("payment.record", input, session, async (tx) => {
    if (input.mode !== "CASH" && !input.referenceNo?.trim()) throw ruleViolation("Enter the transaction reference.");
    await tx.sql`SELECT id FROM "Resident" WHERE id = ${input.residentId} FOR UPDATE`;
    const resident = await tx.resident.findUnique({
      where: { id: input.residentId },
      select: { id: true, code: true, fullName: true },
    });
    if (!resident) throw notFound("Resident");

    /* Read the open invoices under the transaction so a concurrent payment
       cannot allocate the same balance twice. */
    await tx.sql`SELECT id FROM "Invoice" WHERE "residentId" = ${resident.id}
      AND status IN ('ISSUED','OVERDUE','PARTIALLY_PAID') ORDER BY id FOR UPDATE`;
    const openInvoices = await tx.invoice.findMany({
      where: { residentId: resident.id, status: { in: OPEN_STATUSES } },
      orderBy: [{ dueDate: "asc" }, { issueDate: "asc" }, { id: "asc" }],
      select: { id: true, number: true, balance: true, grandTotal: true },
    });

    const plan = input.allocations.length
      ? await explicitAllocations(tx, input, openInvoices)
      : autoAllocate(input.amount, openInvoices);

    const allocatedTotal = plan.length ? sum(plan.map((a) => a.amount)) : ZERO;
    const unallocated = subtract(input.amount, allocatedTotal);

    if (compare(unallocated, ZERO) < 0) {
      /* Defence in depth: the DB CHECK would catch it, but the message here is
         the one an operator can act on. */
      throw ruleViolation(
        `Allocations total Rs. ${allocatedTotal}, which is more than the Rs. ${input.amount} received.`
      );
    }

    const receiptNumber = await nextNumber(tx, { organizationId, key: SequenceKey.RECEIPT });

    const payment = await tx.payment.create({
      data: {
        receiptNumber,
        residentId: resident.id,
        direction: "INBOUND",
        status: "COMPLETED",
        mode: input.mode,
        amount: input.amount,
        unallocatedAmount: unallocated,
        paidAt: input.paidAt,
        referenceNo: input.referenceNo ?? null,
        bankName: input.bankName ?? null,
        proofFileId: input.proofFileId ?? null,
        notes: input.notes ?? null,
        receivedById: session.user.id,
        allocations: {
          create: plan.map((a) => ({
            invoiceId: a.invoiceId,
            installmentId: a.installmentId ?? null,
            amount: a.amount,
            createdById: session.user.id,
          })),
        },
      },
      include: { allocations: true },
    });

    /* Recompute every invoice this payment touched, and any instalments. */
    const touched = [...new Set(plan.map((a) => a.invoiceId))];
    const results = [];
    for (const invoiceId of touched) {
      results.push({ invoiceId, ...(await refreshInvoiceTotals(tx, invoiceId)) });
    }
    await refreshInstallments(tx, touched);

    await recordAudit({
      tx,
      session,
      action: "PAYMENT",
      entity: "Payment",
      entityId: payment.id,
      summary:
        `Received Rs. ${input.amount} from ${resident.fullName} (${resident.code}) by ${input.mode.toLowerCase()}` +
        ` - receipt ${receiptNumber}`,
      metadata: {
        receiptNumber,
        amount: input.amount,
        allocated: allocatedTotal,
        unallocated,
        invoices: plan.map((a) => a.invoiceId),
      },
    });

    return {
      payment: {
        id: payment.id,
        receiptNumber,
        amount: input.amount,
        allocated: allocatedTotal,
        unallocated,
        mode: input.mode,
        paidAt: input.paidAt,
      },
      resident,
      applied: results,
    };
  });
}

/** Oldest due first, never more than each invoice's balance. */
function autoAllocate(available, invoices) {
  let remaining = available;
  const plan = [];

  for (const invoice of invoices) {
    if (compare(remaining, ZERO) <= 0) break;
    const owed = String(invoice.balance);
    if (compare(owed, ZERO) <= 0) continue;
    const applied = compare(remaining, owed) < 0 ? remaining : owed;
    plan.push({ invoiceId: invoice.id, amount: applied });
    remaining = subtract(remaining, applied);
  }

  return plan;
}

/** Validates operator-chosen allocations against real balances. */
async function explicitAllocations(tx, input, openInvoices) {
  const byId = new Map(openInvoices.map((i) => [i.id, i]));
  const perInvoice = new Map();

  for (const allocation of input.allocations) {
    const invoice = byId.get(allocation.invoiceId);
    if (!invoice) {
      throw ruleViolation("One of the selected invoices is not open for payment.");
    }
    if (allocation.installmentId) {
      const line = await tx.paymentInstallment.findFirst({
        where: { id: allocation.installmentId, paymentPlan: { invoiceId: allocation.invoiceId } },
      });
      if (!line) throw ruleViolation("The instalment does not belong to this invoice.");
    }
    perInvoice.set(allocation.invoiceId, add(perInvoice.get(allocation.invoiceId) ?? ZERO, allocation.amount));
  }

  for (const [invoiceId, amount] of perInvoice) {
    const invoice = byId.get(invoiceId);
    if (compare(amount, String(invoice.balance)) > 0) {
      throw ruleViolation(
        `Invoice ${invoice.number} only has Rs. ${String(invoice.balance)} outstanding, but Rs. ${amount} was allocated to it.`
      );
    }
  }

  return input.allocations.map((a) => ({
    invoiceId: a.invoiceId,
    installmentId: a.installmentId,
    amount: a.amount,
  }));
}

/**
 * Recomputes instalment paid amounts from the allocation ledger.
 * Instalments are settled oldest-first from whatever their invoice has been
 * paid, so a plan always reflects the money actually received.
 */
async function refreshInstallments(tx, invoiceIds) {
  for (const invoiceId of invoiceIds) {
    const plan = await tx.paymentPlan.findUnique({
      where: { invoiceId },
      include: { installments: { orderBy: { sequence: "asc" } } },
    });
    if (!plan) continue;

    const invoice = await tx.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      select: { amountPaid: true },
    });

    let remaining = String(invoice.amountPaid);
    for (const installment of plan.installments) {
      if (installment.status === "WAIVED") continue;
      const due = String(installment.amount);
      const applied = compare(remaining, due) < 0 ? remaining : due;
      const status =
        compare(applied, due) >= 0 ? "PAID" : isPositive(applied) ? "PARTIALLY_PAID" : "PENDING";

      await tx.paymentInstallment.update({
        where: { id: installment.id },
        data: { amountPaid: applied, status },
      });
      remaining = subtract(remaining, applied);
    }

    const refreshed = await tx.paymentInstallment.findMany({ where: { paymentPlanId: plan.id } });
    const complete = refreshed.every((i) => i.status === "PAID" || i.status === "WAIVED");

    if (complete && plan.status === "ACTIVE") {
      await tx.paymentPlan.update({ where: { id: plan.id }, data: { status: "COMPLETED" } });
    } else if (!complete && plan.status === "COMPLETED") {
      await tx.paymentPlan.update({ where: { id: plan.id }, data: { status: "ACTIVE" } });
    }
  }
}

/**
 * Reverses a receipt.
 *
 * The payment row stays, marked REVERSED with its reason. Its allocations are
 * retained and excluded from the recomputed invoice totals,
 * which is why balances are derived rather than incremented.
 */
export async function reversePayment(input, session) {
  const { paymentId, reason } = input;
  return financeCommand("payment.reverse", input, session, async (tx) => {
    await tx.sql`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: {
        allocations: { select: { id: true, invoiceId: true } },
        resident: { select: { code: true, fullName: true } },
        refunds: { where: { status: { in: ["REQUESTED", "APPROVED", "PROCESSED"] } }, select: { id: true } },
      },
    });
    if (!payment) throw notFound("Payment");
    if (payment.status === "REVERSED") throw conflict(`Receipt ${payment.receiptNumber} has already been reversed.`);
    if (payment.status !== "COMPLETED" || payment.direction !== "INBOUND") throw ruleViolation("Only completed collections can be reversed.");
    if (payment.receivedById === session.user.id) throw ruleViolation("Another authorized operator must reverse the collection.");
    if (payment.refunds.length > 0) {
      throw ruleViolation(
        `Receipt ${payment.receiptNumber} has a refund against it. Reversing it as well would return the money twice.`
      );
    }

    const touched = [...new Set(payment.allocations.map((a) => a.invoiceId))];

    await tx.sql`SELECT id FROM "Invoice" WHERE id = ANY(${touched}::text[]) ORDER BY id FOR UPDATE`;
    await tx.payment.update({
      where: { id: paymentId },
      data: {
        status: "REVERSED",
        reversedAt: new Date(),
        reversedById: session.user.id,
        reversalReason: reason,
        unallocatedAmount: ZERO,
      },
    });

    for (const invoiceId of touched) await refreshInvoiceTotals(tx, invoiceId);
    await refreshInstallments(tx, touched);

    await recordAudit({
      tx,
      session,
      action: "REFUND",
      entity: "Payment",
      entityId: paymentId,
      summary:
        `Reversed receipt ${payment.receiptNumber} (Rs. ${String(payment.amount)})` +
        ` for ${payment.resident?.fullName ?? "a resident"}`,
      metadata: { reason, invoicesRestored: touched.length },
    });

    return { paymentId, receiptNumber: payment.receiptNumber, invoicesRestored: touched.length };
  });
}

// Refund only unused advances. Applied amounts require a separately approved
// credit/settlement workflow. Never release them as an unlinked cash payment.
async function lockAdvance(tx, claim, excludeId = null) {
  if (!claim.paymentId) throw ruleViolation("Select the original receipt.");
  const [receipt] = await tx.sql`SELECT id, "unallocatedAmount" FROM "Payment"
    WHERE id = ${claim.paymentId} AND "residentId" = ${claim.residentId}
      AND status = 'COMPLETED' AND direction = 'INBOUND' FOR UPDATE`;
  if (!receipt) throw ruleViolation("The original receipt is unavailable for this resident.");
  const [reserved] = await tx.sql`SELECT coalesce(sum(amount),0) AS amount FROM "Refund"
    WHERE "paymentId" = ${receipt.id} AND status IN ('REQUESTED','APPROVED')
      AND id IS DISTINCT FROM ${excludeId}::text`;
  const available = subtract(receipt.unallocatedAmount, reserved.amount);
  if (!isPositive(claim.amount) || compare(claim.amount, available) > 0) {
    throw ruleViolation("The refund exceeds the remaining unreserved credit on this receipt.");
  }
  return receipt;
}

/** Raises a refund request. Money only moves once it is approved. */
export async function requestRefund(input, session) {
  const organizationId = session.user.organizationId;

  return financeCommand("refund.request", input, session, async (tx) => {
    await lockAdvance(tx, input);
    const resident = await tx.resident.findUnique({
      where: { id: input.residentId },
      select: { id: true, code: true, fullName: true },
    });
    if (!resident) throw notFound("Resident");

    const refundNumber = await nextNumber(tx, { organizationId, key: SequenceKey.REFUND });

    const refund = await tx.refund.create({
      data: {
        refundNumber,
        residentId: resident.id,
        paymentId: input.paymentId ?? null,
        invoiceId: null,
        status: "REQUESTED",
        mode: input.mode,
        amount: input.amount,
        reason: input.reason,
        requestedById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "REFUND",
      entity: "Refund",
      entityId: refund.id,
      summary: `Requested refund ${refundNumber} of Rs. ${input.amount} to ${resident.fullName}`,
      metadata: { reason: input.reason },
    });

    return refund;
  });
}

/** Approves or rejects a refund. Approval writes the outbound payment. */
export async function decideRefund(input, session) {
  const organizationId = session.user.organizationId;

  return financeCommand("refund.decide", input, session, async (tx) => {
    await tx.sql`SELECT id FROM "Refund" WHERE id = ${input.refundId} FOR UPDATE`;
    const refund = await tx.refund.findUnique({
      where: { id: input.refundId },
      include: { resident: { select: { code: true, fullName: true } } },
    });
    if (!refund) throw notFound("Refund");
    if (refund.status !== "REQUESTED") {
      throw ruleViolation(`Refund ${refund.refundNumber} has already been ${refund.status.toLowerCase()}.`);
    }

    if (refund.requestedById === session.user.id) throw ruleViolation("Another authorized operator must decide this refund.");
    if (input.decision === "REJECTED") {
      const rejected = await tx.refund.update({
        where: { id: refund.id },
        data: { status: "REJECTED", approvedAt: new Date(), approvedById: session.user.id, notes: input.reason ?? null },
      });
      await recordAudit({
        tx,
        session,
        action: "REFUND",
        entity: "Refund",
        entityId: refund.id,
        summary: `Rejected refund ${refund.refundNumber} of Rs. ${String(refund.amount)}`,
        metadata: { reason: input.reason ?? null },
      });
      return rejected;
    }

    if (input.decision !== "APPROVED") throw ruleViolation("Choose an approval decision.");
    if (refund.mode !== "CASH" && !input.referenceNo?.trim()) throw ruleViolation("Enter the payout reference.");
    const receipt = await lockAdvance(tx, refund, refund.id);
    await tx.payment.update({
      where: { id: receipt.id },
      data: { unallocatedAmount: subtract(receipt.unallocatedAmount, refund.amount) },
    });

    /* An approved refund is money leaving the property, so it gets its own
       OUTBOUND receipt rather than being a note on the request. */
    const receiptNumber = await nextNumber(tx, { organizationId, key: SequenceKey.RECEIPT });

    const payout = await tx.payment.create({
      data: {
        receiptNumber,
        residentId: refund.residentId,
        direction: "OUTBOUND",
        status: "COMPLETED",
        mode: refund.mode,
        amount: String(refund.amount),
        unallocatedAmount: ZERO,
        paidAt: new Date(),
        referenceNo: input.referenceNo ?? null,
        notes: `Refund ${refund.refundNumber}: ${refund.reason}`,
        receivedById: session.user.id,
      },
    });

    await tx.sql`INSERT INTO "RefundDisbursement" ("refundId", "paymentId") VALUES (${refund.id}, ${payout.id})`;
    const processed = await tx.refund.update({
      where: { id: refund.id },
      data: {
        status: "PROCESSED",
        approvedAt: new Date(),
        approvedById: session.user.id,
        processedAt: new Date(),
        referenceNo: input.referenceNo ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "REFUND",
      entity: "Refund",
      entityId: refund.id,
      summary: `Paid refund ${refund.refundNumber} of Rs. ${String(refund.amount)} to ${refund.resident?.fullName ?? "a resident"} - receipt ${receiptNumber}`,
      metadata: { receiptNumber },
    });

    return processed;
  });
}
