import "server-only";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/server/audit";
import { nextNumber, SequenceKey } from "@/lib/server/numbering";
import { add, sum, ZERO } from "@/lib/server/money";

/* ==========================================================================
   RECURRING BILLING

   Raises the monthly rent-and-meals invoice for every open stay.

   Two properties matter more than convenience here:

     IDEMPOTENT   running it twice for the same month must not bill twice. A
                  stay that already has an invoice covering the period is
                  skipped, so a nervous operator clicking again does no harm.

     PREVIEWABLE  `dryRun` returns exactly what would be created without
                  writing anything, because nobody should have to guess what a
                  bulk billing run is about to do to sixty residents.
   ========================================================================== */

function monthBounds(date) {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  return { start, end };
}

/** The stays that should be billed for a period, with what each one owes. */
export async function planRecurringRun({ periodStart, hostelId }) {
  const { start, end } = monthBounds(periodStart);

  const stays = await db.stay.findMany({
    where: {
      status: { in: ["ACTIVE", "NOTICE_PERIOD"] },
      ...(hostelId ? { hostelId } : {}),
      /* Someone admitted after the period ends is not billed for it. */
      admissionDate: { lte: end },
    },
    include: {
      resident: { select: { id: true, code: true, fullName: true } },
      bedAssignments: {
        where: { status: "ACTIVE" },
        include: { bed: { include: { room: { select: { number: true } } } } },
      },
      mealSubscriptions: {
        where: { status: "ACTIVE" },
        include: { mealPlan: { select: { name: true } } },
      },
      invoices: {
        where: { periodStart: { gte: start, lte: end }, status: { notIn: ["VOID", "CANCELLED"] } },
        select: { id: true, number: true },
      },
    },
    orderBy: { code: "asc" },
  });

  return stays.map((stay) => {
    const alreadyBilled = stay.invoices.length > 0;
    const assignment = stay.bedAssignments[0] ?? null;
    const meal = stay.mealSubscriptions[0] ?? null;

    const items = [];
    items.push({
      chargeType: "RENT",
      description: assignment
        ? `Rent - room ${assignment.bed.room.number}, bed ${assignment.bed.label}`
        : "Rent",
      quantity: "1",
      unitPrice: String(stay.monthlyRent),
      discountAmount: ZERO,
      lineTotal: String(stay.monthlyRent),
      taxable: false,
    });

    if (meal) {
      items.push({
        chargeType: "MEAL",
        description: `Meals - ${meal.mealPlan.name}`,
        quantity: "1",
        unitPrice: String(meal.monthlyCharge),
        discountAmount: ZERO,
        lineTotal: String(meal.monthlyCharge),
        taxable: false,
      });
    }

    const total = sum(items.map((i) => i.lineTotal));

    return {
      stayId: stay.id,
      stayCode: stay.code,
      residentId: stay.resident.id,
      residentCode: stay.resident.code,
      residentName: stay.resident.fullName,
      roomNumber: assignment?.bed.room.number ?? null,
      bedLabel: assignment?.bed.label ?? null,
      mealPlanName: meal?.mealPlan.name ?? null,
      items,
      total,
      alreadyBilled,
      existingInvoice: stay.invoices[0]?.number ?? null,
    };
  });
}

/**
 * Runs the monthly billing.
 * With `dryRun` it only reports; otherwise it writes each invoice in its own
 * transaction so one bad stay cannot abort the whole run.
 */
export async function runRecurringBilling(input, session) {
  const organizationId = session.user.organizationId;
  const plan = await planRecurringRun(input);
  const { start, end } = monthBounds(input.periodStart);

  const billable = plan.filter((row) => !row.alreadyBilled);
  const skipped = plan.filter((row) => row.alreadyBilled);

  if (input.dryRun) {
    return {
      dryRun: true,
      periodStart: start,
      periodEnd: end,
      wouldBill: billable.length,
      wouldSkip: skipped.length,
      total: billable.length ? sum(billable.map((r) => r.total)) : ZERO,
      rows: plan,
    };
  }

  const created = [];
  const failed = [];

  for (const row of billable) {
    try {
      const invoice = await db.$transaction(async (tx) => {
        /* Re-check inside the transaction: a concurrent run may have billed
           this stay since the plan was drawn up. */
        const existing = await tx.invoice.findFirst({
          where: {
            stayId: row.stayId,
            periodStart: { gte: start, lte: end },
            status: { notIn: ["VOID", "CANCELLED"] },
          },
          select: { id: true },
        });
        if (existing) return null;

        const number = await nextNumber(tx, { organizationId, key: SequenceKey.INVOICE });

        return tx.invoice.create({
          data: {
            number,
            residentId: row.residentId,
            stayId: row.stayId,
            status: "ISSUED",
            issueDate: start,
            dueDate: input.dueDate,
            periodStart: start,
            periodEnd: end,
            subtotal: row.total,
            discountTotal: ZERO,
            taxableAmount: ZERO,
            taxRate: "0.00",
            taxTotal: ZERO,
            grandTotal: row.total,
            amountPaid: ZERO,
            balance: row.total,
            notes: `Monthly charges for ${start.toISOString().slice(0, 7)}.`,
            issuedAt: new Date(),
            issuedById: session.user.id,
            createdById: session.user.id,
            items: { create: row.items },
          },
        });
      });

      if (invoice) created.push({ ...row, invoiceNumber: invoice.number, invoiceId: invoice.id });
      else skipped.push(row);
    } catch (error) {
      failed.push({ ...row, error: error.message });
    }
  }

  if (created.length > 0) {
    await recordAudit({
      session,
      action: "CREATE",
      entity: "Invoice",
      summary: `Ran monthly billing for ${start.toISOString().slice(0, 7)}: ${created.length} invoice(s), Rs. ${sum(
        created.map((c) => c.total)
      )}`,
      metadata: {
        period: start.toISOString().slice(0, 7),
        created: created.length,
        skipped: skipped.length,
        failed: failed.length,
      },
    });
  }

  return {
    dryRun: false,
    periodStart: start,
    periodEnd: end,
    created: created.length,
    skipped: skipped.length,
    failed: failed.length,
    total: created.length ? sum(created.map((c) => c.total)) : ZERO,
    rows: created,
    failures: failed,
  };
}

/** Marks overdue anything past its due date that still owes money. */
export async function markOverdueInvoices(session) {
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const result = await db.invoice.updateMany({
    where: { status: { in: ["ISSUED", "PARTIALLY_PAID"] }, dueDate: { lt: today }, balance: { gt: 0 } },
    data: { status: "OVERDUE" },
  });

  if (result.count > 0 && session) {
    await recordAudit({
      session,
      action: "UPDATE",
      entity: "Invoice",
      summary: `Marked ${result.count} invoice(s) overdue`,
    });
  }

  return result.count;
}

/** Total contracted monthly income across open stays. */
export async function contractedMonthly({ hostelId } = {}) {
  const stays = await db.stay.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] }, ...(hostelId ? { hostelId } : {}) },
    select: {
      monthlyRent: true,
      mealSubscriptions: { where: { status: "ACTIVE" }, select: { monthlyCharge: true } },
    },
  });

  return stays.reduce((total, stay) => {
    const meals = stay.mealSubscriptions.reduce((t, m) => add(t, String(m.monthlyCharge)), ZERO);
    return add(total, add(String(stay.monthlyRent), meals));
  }, ZERO);
}
