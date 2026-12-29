import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { notFound, ruleViolation } from "@/server/result";
import { add, compare, fromPaisa, toPaisa, subtract, sum, ZERO } from "@/server/money";

/* ==========================================================================
   INVOICES

   An invoice is editable only while it is a DRAFT. The moment it is ISSUED it
   becomes a financial document and stops being editable at all - not "editable
   by an admin", not "editable until paid". Corrections happen by:

     VOID          the whole thing was wrong and nothing has been paid
     CREDIT NOTE   part or all of it should be reversed after the fact

   Both leave the original standing and readable, which is the point: an
   operator, an auditor or a resident must be able to see what was billed and
   what happened next, not a rewritten history that looks tidy.
   ========================================================================== */

/** Statuses at which an invoice is still an editable draft. */
const EDITABLE = new Set(["DRAFT"]);

/** Statuses that mean money can still be collected against it. */
export const OPEN_STATUSES = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"];

// Round once at the paisa boundary. Decimal quantity and percentage inputs
// are scaled as integers before multiplication, including half-paisa ties.
function scaledAmount(amount, factor, divisor = 1n) {
  const [units, fraction = ""] = String(factor).split(".");
  if (!/^\d+$/.test(units) || !/^\d{0,3}$/.test(fraction)) throw ruleViolation("Invalid decimal factor.");
  const numerator = BigInt(toPaisa(amount)) * BigInt(units + fraction);
  const denominator = divisor * (10n ** BigInt(fraction.length));
  const absolute = numerator < 0n ? -numerator : numerator;
  const rounded = (absolute + denominator / 2n) / denominator;
  return fromPaisa(Number(numerator < 0n ? -rounded : rounded));
}

/**
 * Totals an invoice from its lines, in integer paisa.
 * Returned as decimal strings ready for the Decimal columns.
 */
export function totalInvoice(items, taxRate = "0.00") {
  let subtotal = ZERO;
  let discountTotal = ZERO;
  let taxableAmount = ZERO;

  const lines = items.map((item) => {
    const gross = scaledAmount(item.unitPrice, item.quantity);
    const discount = item.discountAmount ?? ZERO;
    /* A DISCOUNT line carries its value as a negative unit price, so it
       subtracts naturally rather than needing a special case downstream. */
    const lineTotal = subtract(gross, discount);

    subtotal = add(subtotal, lineTotal);
    discountTotal = add(discountTotal, discount);
    if (item.taxable) taxableAmount = add(taxableAmount, lineTotal);

    return { ...item, quantity: String(item.quantity), lineTotal };
  });

  const taxTotal = scaledAmount(taxableAmount, taxRate, 100n);
  const grandTotal = add(subtotal, taxTotal);

  return { lines, subtotal, discountTotal, taxableAmount, taxTotal, grandTotal };
}

/** Recomputes an invoice's paid/balance/status from its allocations. */
export async function refreshInvoiceTotals(tx, invoiceId) {
  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { allocations: { where: { payment: { status: "COMPLETED" } }, select: { amount: true } } },
  });

  /* amountPaid is derived from the allocation ledger, never incremented in
     place - that is what keeps it honest when a payment is reversed. */
  const amountPaid = invoice.allocations.length
    ? sum(invoice.allocations.map((a) => String(a.amount)))
    : ZERO;
  const grandTotal = String(invoice.grandTotal);
  const balance = subtract(subtract(grandTotal, amountPaid), invoice.creditedAmount);

  let status = invoice.status;
  if (!["DRAFT", "CANCELLED", "VOID"].includes(status)) {
    if (compare(balance, ZERO) <= 0) status = "PAID";
    else if (compare(amountPaid, ZERO) > 0) status = "PARTIALLY_PAID";
    else if (invoice.dueDate < startOfToday()) status = "OVERDUE";
    else status = "ISSUED";
  }

  await tx.invoice.update({
    where: { id: invoiceId },
    data: { amountPaid, balance, status },
  });

  return { amountPaid, balance, status, grandTotal };
}

function startOfToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/**
 * Creates an invoice, as a draft or issued outright.
 * Numbering is only consumed on issue, so abandoned drafts leave no gap.
 */
export async function createInvoice(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    if (input.stayId) {
      const stay = await tx.stay.findUnique({ where: { id: input.stayId }, select: { id: true, residentId: true } });
      if (!stay) throw notFound("Stay");
      if (input.residentId && input.residentId !== stay.residentId) {
        throw ruleViolation("That stay belongs to a different resident.");
      }
      input = { ...input, residentId: input.residentId ?? stay.residentId };
    }

    const totals = totalInvoice(input.items, input.taxRate);

    if (compare(totals.grandTotal, ZERO) < 0) {
      throw ruleViolation("An invoice cannot total less than zero. Use a credit note instead.");
    }

    /* A draft carries a placeholder number so the column stays unique without
       burning a real one; issuing swaps it for the sequenced value. */
    const number = input.issueNow
      ? await nextNumber(tx, { organizationId, key: SequenceKey.INVOICE })
      : `DRAFT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const invoice = await tx.invoice.create({
      data: {
        number,
        residentId: input.residentId ?? null,
        stayId: input.stayId ?? null,
        status: input.issueNow ? "ISSUED" : "DRAFT",
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        periodStart: input.periodStart ?? null,
        periodEnd: input.periodEnd ?? null,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxableAmount: totals.taxableAmount,
        taxRate: input.taxRate,
        taxTotal: totals.taxTotal,
        grandTotal: totals.grandTotal,
        amountPaid: ZERO,
        balance: totals.grandTotal,
        notes: input.notes ?? null,
        terms: input.terms ?? null,
        issuedAt: input.issueNow ? new Date() : null,
        issuedById: input.issueNow ? session.user.id : null,
        createdById: session.user.id,
        items: {
          create: totals.lines.map((line) => ({
            chargeType: line.chargeType,
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            discountAmount: line.discountAmount ?? ZERO,
            lineTotal: line.lineTotal,
            taxable: line.taxable ?? false,
            discountApprovedById: line.chargeType === "DISCOUNT" ? session.user.id : null,
          })),
        },
      },
      include: { items: true },
    });

    await recordAudit({
      tx,
      session,
      action: input.issueNow ? "INVOICE_ISSUE" : "CREATE",
      entity: "Invoice",
      entityId: invoice.id,
      summary: input.issueNow
        ? `Issued invoice ${invoice.number} for Rs. ${totals.grandTotal}`
        : `Created draft invoice for Rs. ${totals.grandTotal}`,
      metadata: { grandTotal: totals.grandTotal, lines: totals.lines.length },
    });

    return invoice;
  });
}

/** Edits a draft. Refuses anything that has been issued. */
export async function updateDraftInvoice(input, session) {
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Invoice" WHERE id = ${input.invoiceId} FOR UPDATE`;
    const existing = await tx.invoice.findUnique({ where: { id: input.invoiceId }, include: { items: true } });
    if (!existing) throw notFound("Invoice");

    if (!EDITABLE.has(existing.status)) {
      throw ruleViolation(
        `Invoice ${existing.number} has been issued and cannot be edited. Void it or raise a credit note instead.`
      );
    }

    const items = input.items ?? existing.items;
    const taxRate = input.taxRate ?? String(existing.taxRate);
    const totals = totalInvoice(items, taxRate);

    if (input.items) {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
    }

    const invoice = await tx.invoice.update({
      where: { id: existing.id },
      data: {
        ...(input.issueDate ? { issueDate: input.issueDate } : {}),
        ...(input.dueDate ? { dueDate: input.dueDate } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.terms !== undefined ? { terms: input.terms } : {}),
        taxRate,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxableAmount: totals.taxableAmount,
        taxTotal: totals.taxTotal,
        grandTotal: totals.grandTotal,
        amountPaid: ZERO,
        balance: totals.grandTotal,
        ...(input.items
          ? {
              items: {
                create: totals.lines.map((line) => ({
                  chargeType: line.chargeType,
                  description: line.description,
                  quantity: line.quantity,
                  unitPrice: line.unitPrice,
                  discountAmount: line.discountAmount ?? ZERO,
                  lineTotal: line.lineTotal,
                  taxable: line.taxable ?? false,
                  discountApprovedById: line.chargeType === "DISCOUNT" ? session.user.id : null,
                })),
              },
            }
          : {}),
      },
      include: { items: true },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "Invoice",
      entityId: invoice.id,
      summary: `Edited draft invoice, now Rs. ${totals.grandTotal}`,
      before: { grandTotal: existing.grandTotal },
      after: { grandTotal: invoice.grandTotal },
    });

    return invoice;
  });
}

/** Issues a draft: allocates its real number and freezes it. */
export async function issueInvoice({ invoiceId }, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId }, include: { items: true } });
    if (!invoice) throw notFound("Invoice");
    if (invoice.status !== "DRAFT") throw ruleViolation(`Invoice ${invoice.number} has already been issued.`);
    if (compare(invoice.taxRate, ZERO) !== 0 || invoice.items.some(item => item.taxable || item.chargeType === "DEPOSIT")) {
      throw ruleViolation("This draft requires a finance-approved tax or deposit workflow.");
    }
    if (invoice.items.length === 0) throw ruleViolation("An invoice needs at least one line before it can be issued.");

    const number = await nextNumber(tx, { organizationId, key: SequenceKey.INVOICE });

    const issued = await tx.invoice.update({
      where: { id: invoiceId },
      data: { number, status: "ISSUED", issuedAt: new Date(), issuedById: session.user.id },
    });

    await recordAudit({
      tx,
      session,
      action: "INVOICE_ISSUE",
      entity: "Invoice",
      entityId: invoiceId,
      summary: `Issued invoice ${number} for Rs. ${String(issued.grandTotal)}`,
      metadata: { grandTotal: String(issued.grandTotal) },
    });

    return issued;
  });
}

/**
 * Voids an invoice outright.
 * Only possible while nothing has been paid against it - once money has moved,
 * the honest correction is a credit note, which leaves both sides visible.
 */
export async function voidInvoice({ invoiceId, reason }, session) {
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
    const invoice = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { allocations: { where: { payment: { status: "COMPLETED" } }, select: { id: true } } },
    });
    if (!invoice) throw notFound("Invoice");
    if (invoice.status === "VOID" || invoice.status === "CANCELLED") {
      throw ruleViolation(`Invoice ${invoice.number} is already void.`);
    }
    if (invoice.creditsInvoiceId || compare(invoice.creditedAmount, ZERO) > 0) throw ruleViolation("A credited document cannot be voided.");
    if (invoice.allocations.length > 0) {
      throw ruleViolation(
        `Invoice ${invoice.number} has payments applied to it. Raise a credit note instead, so the payment history stays intact.`
      );
    }

    /* The figures are deliberately left alone. Zeroing the balance would both
       break `balance = grandTotal - amountPaid` (the database refuses it) and
       erase the record of what was billed. VOID is a status, not an eraser:
       every outstanding query filters on status, so a voided invoice stops
       counting towards debt while still showing exactly what was raised. */
    const voided = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: "VOID",
        cancelledAt: new Date(),
        cancelledById: session.user.id,
        cancelReason: reason,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "INVOICE_VOID",
      entity: "Invoice",
      entityId: invoiceId,
      summary: `Voided invoice ${invoice.number} (Rs. ${String(invoice.grandTotal)})`,
      metadata: { reason },
    });

    return voided;
  });
}

/**
 * Raises a credit note against an issued invoice.
 *
 * The credit note is itself an invoice, with negative lines, linked back to the
 * original through `creditsInvoiceId`. The original is left exactly as it was.
 */
export async function creditInvoice({ invoiceId, reason, amount }, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
    const original = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!original) throw notFound("Invoice");
    if (original.status === "DRAFT") {
      throw ruleViolation("A draft has not been issued yet - edit or delete it rather than crediting it.");
    }
    if (["VOID", "CANCELLED"].includes(original.status) || original.creditsInvoiceId) throw ruleViolation("That invoice is void; there is nothing to credit.");

    const creditable = String(original.balance);
    const creditAmount = amount ?? creditable;

    if (compare(creditAmount, ZERO) <= 0) {
      throw ruleViolation("There is nothing outstanding on that invoice to credit.");
    }
    if (compare(creditAmount, creditable) > 0) {
      throw ruleViolation(
        `A credit note cannot exceed the outstanding amount of Rs. ${creditable}.`
      );
    }

    const number = await nextNumber(tx, { organizationId, key: SequenceKey.INVOICE });

    const creditNote = await tx.invoice.create({
      data: {
        number,
        residentId: original.residentId,
        stayId: original.stayId,
        status: "PAID",
        issueDate: startOfToday(),
        dueDate: startOfToday(),
        subtotal: `-${creditAmount}`,
        discountTotal: ZERO,
        taxableAmount: ZERO,
        taxRate: "0.00",
        taxTotal: ZERO,
        grandTotal: `-${creditAmount}`,
        amountPaid: ZERO,
        balance: `-${creditAmount}`,
        notes: `Credit note against ${original.number}. ${reason}`,
        creditsInvoiceId: original.id,
        issuedAt: new Date(),
        issuedById: session.user.id,
        createdById: session.user.id,
        items: {
          create: [
            {
              chargeType: "CUSTOM",
              description: `Credit against invoice ${original.number}`,
              quantity: "1",
              unitPrice: `-${creditAmount}`,
              discountAmount: ZERO,
              lineTotal: `-${creditAmount}`,
              taxable: false,
            },
          ],
        },
      },
    });

    const balance = subtract(creditable, creditAmount);
    await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        balance,
        creditedAmount: add(original.creditedAmount, creditAmount),
        status: compare(balance, ZERO) === 0 ? "PAID" : original.status,
      },
    });
    await recordAudit({
      tx,
      session,
      action: "INVOICE_VOID",
      entity: "Invoice",
      entityId: creditNote.id,
      summary: `Raised credit note ${number} for Rs. ${creditAmount} against ${original.number}`,
      metadata: { originalInvoice: original.number, amount: creditAmount, reason },
    });

    return creditNote;
  });
}
