"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db";
import { requirePermission, sessionHas } from "@/server/auth";
import { recordAudit } from "@/server/audit";
import { forbidden, notFound, ok, ruleViolation, toFailure } from "@/server/result";
import { cuid } from "@/lib/validation/common";
import {
  approveRefundSchema,
  creditNoteSchema,
  createInvoiceSchema,
  issueInvoiceSchema,
  paymentPlanSchema,
  recordPaymentSchema,
  refundSchema,
  reversePaymentSchema,
  runRecurringSchema,
  updateDraftInvoiceSchema,
  voidInvoiceSchema,
  waiveInstallmentSchema,
} from "@/lib/validation/billing";
import {
  createInvoice,
  creditInvoice,
  issueInvoice,
  updateDraftInvoice,
  voidInvoice,
} from "@/server/billing/invoices";
import { decideRefund, recordPayment, requestRefund, reversePayment } from "@/server/billing/payments";
import { runRecurringBilling } from "@/server/billing/recurring";
import { getInvoiceDetail, getResidentAccount } from "@/server/billing/queries";
import { assertReconciles, splitEvenly } from "@/server/money";

/* ==========================================================================
   BILLING SERVER ACTIONS

   Each one checks a permission on the SERVER before it validates, and every
   money-moving operation is delegated to a service that owns its transaction.
   ========================================================================== */

function refreshBillingViews() {
  revalidatePath("/admin/billing");
  revalidatePath("/admin/accounts");
  revalidatePath("/admin/residents");
  revalidatePath("/admin");
}

/* --------------------------------------------------------------------------
   Invoices
   -------------------------------------------------------------------------- */

function validatePostingScope(input) {
  if (Number(input.taxRate ?? 0) !== 0 || input.items?.some(item => item.taxable)) {
    throw ruleViolation("Tax invoicing requires a finance-approved tax profile.");
  }
  if (input.items?.some(item => item.chargeType === "DEPOSIT")) {
    throw ruleViolation("Security deposits require a separately approved liability workflow.");
  }
}

export async function createInvoiceAction(payload) {
  try {
    const session = await requirePermission("billing.invoice.create");
    const input = createInvoiceSchema.parse(payload);
    validatePostingScope(input);

    /* Discount lines are separately permissioned: writing money off is not the
       same authority as raising a bill. */
    if (input.items.some((i) => i.chargeType === "DISCOUNT" || Number(i.discountAmount) > 0 || Number(i.unitPrice) < 0) && !sessionHas(session, "billing.discount.apply")) {
      throw forbidden("You do not have permission to apply a discount.");
    }
    if (input.issueNow && !sessionHas(session, "billing.invoice.issue")) {
      throw forbidden("You do not have permission to issue an invoice.");
    }

    const invoice = await createInvoice(input, session);
    refreshBillingViews();
    return ok({ id: invoice.id, number: invoice.number, status: invoice.status, grandTotal: String(invoice.grandTotal) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function updateDraftInvoiceAction(payload) {
  try {
    const session = await requirePermission("billing.invoice.create");
    const input = updateDraftInvoiceSchema.parse(payload);
    validatePostingScope(input);

    if (input.items?.some((i) => i.chargeType === "DISCOUNT" || Number(i.discountAmount) > 0 || Number(i.unitPrice) < 0) && !sessionHas(session, "billing.discount.apply")) {
      throw forbidden("You do not have permission to apply a discount.");
    }

    const invoice = await updateDraftInvoice(input, session);
    refreshBillingViews();
    return ok({ id: invoice.id, grandTotal: String(invoice.grandTotal) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function issueInvoiceAction(payload) {
  try {
    const session = await requirePermission("billing.invoice.issue");
    const invoice = await issueInvoice(issueInvoiceSchema.parse(payload), session);
    refreshBillingViews();
    return ok({ id: invoice.id, number: invoice.number });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function voidInvoiceAction(payload) {
  try {
    const session = await requirePermission("billing.invoice.void");
    const invoice = await voidInvoice(voidInvoiceSchema.parse(payload), session);
    refreshBillingViews();
    return ok({ id: invoice.id, number: invoice.number });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function creditInvoiceAction(payload) {
  try {
    const session = await requirePermission("billing.invoice.void");
    const note = await creditInvoice(creditNoteSchema.parse(payload), session);
    refreshBillingViews();
    return ok({ id: note.id, number: note.number, amount: String(note.grandTotal) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function invoiceDetailAction(invoiceId) {
  try {
    await requirePermission("billing.invoice.view");
    const invoice = await getInvoiceDetail(cuid.parse(invoiceId));
    if (!invoice) throw notFound("Invoice");
    return ok(invoice);
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Payments
   -------------------------------------------------------------------------- */

export async function residentAccountAction(residentId) {
  try {
    await requirePermission("billing.payment.view");
    const account = await getResidentAccount(cuid.parse(residentId));
    if (!account) throw notFound("Resident");
    return ok(account);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function recordPaymentAction(payload) {
  try {
    const session = await requirePermission("billing.payment.record");
    const result = await recordPayment(recordPaymentSchema.parse(payload), session);
    refreshBillingViews();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function reversePaymentAction(payload) {
  try {
    const session = await requirePermission("billing.payment.reverse");
    const result = await reversePayment(reversePaymentSchema.parse(payload), session);
    refreshBillingViews();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function requestRefundAction(payload) {
  try {
    const session = await requirePermission("billing.refund.request");
    const refund = await requestRefund(refundSchema.parse(payload), session);
    refreshBillingViews();
    return ok({ id: refund.id, refundNumber: refund.refundNumber, amount: String(refund.amount) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function decideRefundAction(payload) {
  try {
    const session = await requirePermission("billing.refund.approve");
    const refund = await decideRefund(approveRefundSchema.parse(payload), session);
    refreshBillingViews();
    return ok({ id: refund.id, status: refund.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Payment plans
   -------------------------------------------------------------------------- */

function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export async function createPaymentPlanAction(payload) {
  try {
    const session = await requirePermission("billing.plan.manage");
    const input = paymentPlanSchema.parse(payload);

    const result = await db.transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: input.invoiceId },
        include: { paymentPlan: { select: { id: true } } },
      });
      if (!invoice) throw notFound("Invoice");
      if (invoice.paymentPlan) throw ruleViolation(`Invoice ${invoice.number} already has a payment plan.`);
      if (invoice.status === "DRAFT") throw ruleViolation("Issue the invoice before setting up a payment plan.");

      const grandTotal = String(invoice.grandTotal);
      const amounts =
        input.type === "ONE_SHOT"
          ? [grandTotal]
          : input.amounts.length === input.installmentCount
            ? input.amounts
            : splitEvenly(grandTotal, input.installmentCount);

      /* The rule the brief is explicit about, checked in integer paisa before a
         single instalment row exists. */
      assertReconciles(amounts, grandTotal, "Payment instalments");

      const plan = await tx.paymentPlan.create({
        data: {
          invoiceId: invoice.id,
          stayId: invoice.stayId,
          type: input.type,
          status: "ACTIVE",
          totalAmount: grandTotal,
          installmentCount: amounts.length,
          createdById: session.user.id,
          installments: {
            create: amounts.map((amount, index) => ({
              sequence: index + 1,
              amount,
              amountPaid: "0.00",
              status: "PENDING",
              dueDate: addMonths(input.firstDueDate, index),
            })),
          },
        },
        include: { installments: { orderBy: { sequence: "asc" } } },
      });

      await recordAudit({
        tx,
        session,
        action: "CREATE",
        entity: "PaymentPlan",
        entityId: plan.id,
        summary: `Set up a ${input.type === "ONE_SHOT" ? "one-shot" : `${amounts.length}-instalment`} plan on invoice ${invoice.number}`,
        metadata: { grandTotal, amounts },
      });

      return plan;
    });

    refreshBillingViews();
    return ok({
      id: result.id,
      type: result.type,
      installments: result.installments.map((i) => ({ sequence: i.sequence, amount: String(i.amount), dueDate: i.dueDate })),
    });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function waiveInstallmentAction(payload) {
  try {
    const session = await requirePermission("billing.discount.apply");
    const input = waiveInstallmentSchema.parse(payload);

    await db.transaction(async (tx) => {
      const installment = await tx.paymentInstallment.findUnique({
        where: { id: input.installmentId },
        include: { paymentPlan: { include: { invoice: { select: { number: true } } } } },
      });
      if (!installment) throw notFound("Instalment");
      if (installment.status === "PAID") throw ruleViolation("That instalment has already been paid.");
      if (installment.status === "WAIVED") throw ruleViolation("That instalment is already waived.");

      await tx.paymentInstallment.update({
        where: { id: installment.id },
        data: {
          status: "WAIVED",
          waivedAt: new Date(),
          waivedById: session.user.id,
          waiveReason: input.reason,
        },
      });

      await recordAudit({
        tx,
        session,
        action: "UPDATE",
        entity: "PaymentInstallment",
        entityId: installment.id,
        summary: `Waived instalment ${installment.sequence} of Rs. ${String(installment.amount)} on invoice ${installment.paymentPlan.invoice.number}`,
        metadata: { reason: input.reason },
      });
    });

    refreshBillingViews();
    return ok({ installmentId: input.installmentId });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Recurring billing
   -------------------------------------------------------------------------- */

export async function runRecurringBillingAction(payload) {
  try {
    const session = await requirePermission("billing.invoice.issue");
    const input = runRecurringSchema.parse(payload);
    const result = await runRecurringBilling(input, session);
    if (!input.dryRun) refreshBillingViews();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}
