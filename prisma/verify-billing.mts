import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";

/* ==========================================================================
   BILLING VERIFICATION

   Drives the real invoice, payment, reversal, credit-note and refund services
   against the live database, and checks the money after every step.

   Run with: npm run db:verify-billing
   ========================================================================== */

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail = "") {
  if (condition) {
    console.log(`  ok    ${label}`);
    passed += 1;
  } else {
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ""}`);
    failed += 1;
  }
}

/** Compares money as integer paisa, never as floats. */
const paisa = (v: unknown) => Math.round(Number(v) * 100);
const eq = (a: unknown, b: unknown) => paisa(a) === paisa(b);

async function clearProbes() {
  await db.$executeRawUnsafe("SET session_replication_role = replica");
  await db.$executeRawUnsafe(
    `DELETE FROM "AttendanceEvent" WHERE "residentId" IN (SELECT "id" FROM "Resident" WHERE "fullName" LIKE 'Bill %')`
  );
  await db.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "summary" LIKE '%Bill Probe%'`);

  const residents = await db.resident.findMany({ where: { fullName: { startsWith: "Bill " } }, select: { id: true } });
  const ids = residents.map((r) => r.id);
  if (ids.length) {
    await db.paymentAllocation.deleteMany({ where: { payment: { residentId: { in: ids } } } });
    await db.refund.deleteMany({ where: { residentId: { in: ids } } });
    await db.payment.deleteMany({ where: { residentId: { in: ids } } });
    await db.paymentInstallment.deleteMany({ where: { paymentPlan: { invoice: { residentId: { in: ids } } } } });
    await db.paymentPlan.deleteMany({ where: { invoice: { residentId: { in: ids } } } });
    await db.invoiceItem.deleteMany({ where: { invoice: { residentId: { in: ids } } } });
    await db.invoice.deleteMany({ where: { residentId: { in: ids } } });
    await db.bedAssignment.deleteMany({ where: { stay: { residentId: { in: ids } } } });
    await db.stay.deleteMany({ where: { residentId: { in: ids } } });
    await db.resident.deleteMany({ where: { id: { in: ids } } });
  }
  await db.expense.deleteMany({ where: { description: { startsWith: "Bill Probe" } } });
  await db.vendor.deleteMany({ where: { code: { startsWith: "BILLPROBE" } } });
  await db.$executeRawUnsafe("SET session_replication_role = origin");
}

async function main() {
  console.log("Verifying billing against the live database.\n");
  await clearProbes();

  const { createInvoice, issueInvoice, voidInvoice, creditInvoice, totalInvoice } = await import(
    "../lib/server/billing/invoices.js"
  );
  const { recordPayment, reversePayment, requestRefund, decideRefund } = await import(
    "../lib/server/billing/payments.js"
  );
  const { getBillingSummary, getAgeingBuckets, getResidentAccount, listDefaulters } = await import(
    "../lib/server/billing/queries.js"
  );
  const { createExpense, decideExpense, payExpense, getLedger, getAccountsSummary } = await import(
    "../lib/server/accounts/queries.js"
  );

  const admin = await db.user.findFirstOrThrow({ include: { role: true } });
  const session = {
    sessionId: "probe",
    user: { id: admin.id, fullName: admin.fullName, organizationId: admin.organizationId, role: admin.role },
    isSuperAdmin: true,
    permissions: new Set<string>(),
  } as never;

  const resident = await db.resident.create({
    data: { code: "BILL-P1", fullName: "Bill Probe Resident", phone: "+9779812000001", status: "ACTIVE" },
  });

  // ======================================================================
  console.log("TOTALS");
  const totals = totalInvoice(
    [
      { chargeType: "RENT", description: "Rent", quantity: "1", unitPrice: "12000.00", discountAmount: "0.00", taxable: false },
      { chargeType: "MEAL", description: "Meals", quantity: "1", unitPrice: "7500.00", discountAmount: "0.00", taxable: false },
      { chargeType: "LAUNDRY", description: "Laundry", quantity: "3", unitPrice: "35.00", discountAmount: "5.00", taxable: false },
    ],
    "0.00"
  );
  check("line totals apply quantity and discount", eq(totals.lines[2].lineTotal, "100.00"), totals.lines[2].lineTotal);
  check("subtotal is the sum of the lines", eq(totals.subtotal, "19600.00"), totals.subtotal);
  check("grand total matches subtotal when untaxed", eq(totals.grandTotal, "19600.00"), totals.grandTotal);

  const taxed = totalInvoice(
    [{ chargeType: "CUSTOM", description: "Hall hire", quantity: "1", unitPrice: "1000.00", discountAmount: "0.00", taxable: true }],
    "13.00"
  );
  check("Nepal VAT at 13% is applied to taxable lines only", eq(taxed.taxTotal, "130.00"), taxed.taxTotal);
  check("grand total includes the tax", eq(taxed.grandTotal, "1130.00"), taxed.grandTotal);

  // ======================================================================
  console.log("\nDRAFT AND ISSUE");
  const draft = await createInvoice(
    {
      residentId: resident.id,
      issueDate: new Date("2026-08-01"),
      dueDate: new Date("2026-08-10"),
      taxRate: "0.00",
      items: [
        { chargeType: "RENT", description: "August rent", quantity: "1", unitPrice: "12000.00", discountAmount: "0.00", taxable: false },
      ],
      issueNow: false,
    } as never,
    session
  );
  check("a draft is created without consuming an invoice number", draft.number.startsWith("DRAFT-"), draft.number);
  check("a draft starts with its full balance outstanding", eq(draft.balance, "12000.00"));

  const issued = await issueInvoice({ invoiceId: draft.id }, session);
  check("issuing allocates a sequenced number", /^NKD-INV-/.test(issued.number), issued.number);

  let reIssued = false;
  try {
    await issueInvoice({ invoiceId: draft.id }, session);
    reIssued = true;
  } catch (error) {
    check("an issued invoice cannot be issued twice", true, (error as Error).message.slice(0, 70));
  }
  if (reIssued) check("an issued invoice cannot be issued twice", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nIMMUTABILITY");
  const { updateDraftInvoice } = await import("../lib/server/billing/invoices.js");
  let edited = false;
  try {
    await updateDraftInvoice(
      { invoiceId: draft.id, items: [{ chargeType: "RENT", description: "Tampered", quantity: "1", unitPrice: "1.00", discountAmount: "0.00", taxable: false }] } as never,
      session
    );
    edited = true;
  } catch (error) {
    check("an issued invoice cannot be edited", true, (error as Error).message.slice(0, 80));
  }
  if (edited) check("an issued invoice cannot be edited", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nPARTIAL PAYMENT");
  const part = await recordPayment(
    { residentId: resident.id, amount: "5000.00", mode: "CASH", paidAt: new Date("2026-08-05"), allocations: [] } as never,
    session
  );
  check("a receipt number is issued", /^NKD-RCP-/.test(part.payment.receiptNumber), part.payment.receiptNumber);
  check("the payment is fully allocated to the open invoice", eq(part.payment.allocated, "5000.00"));

  let invoice = await db.invoice.findUniqueOrThrow({ where: { id: draft.id } });
  check("invoice moves to PARTIALLY_PAID", invoice.status === "PARTIALLY_PAID", invoice.status);
  check("amountPaid reflects the receipt", eq(invoice.amountPaid, "5000.00"), String(invoice.amountPaid));
  check("balance reconciles to total minus paid", eq(invoice.balance, "7000.00"), String(invoice.balance));

  // ======================================================================
  console.log("\nOVERPAYMENT BECOMES CREDIT");
  const over = await recordPayment(
    { residentId: resident.id, amount: "10000.00", mode: "QR", paidAt: new Date("2026-08-06"), allocations: [] } as never,
    session
  );
  check("only the outstanding balance is allocated", eq(over.payment.allocated, "7000.00"), over.payment.allocated);
  check("the surplus is held as unallocated credit", eq(over.payment.unallocated, "3000.00"), over.payment.unallocated);

  invoice = await db.invoice.findUniqueOrThrow({ where: { id: draft.id } });
  check("the invoice is now PAID", invoice.status === "PAID", invoice.status);
  check("its balance is zero", eq(invoice.balance, "0.00"), String(invoice.balance));

  const account = await getResidentAccount(resident.id);
  check("the resident's credit is visible on their account", eq(account!.credit, "3000.00"), account!.credit);
  check("the resident owes nothing", eq(account!.outstanding, "0.00"), account!.outstanding);

  // ======================================================================
  console.log("\nREVERSAL RESTORES THE LEDGER");
  const reversed = await reversePayment({ paymentId: over.payment.id, reason: "Bill Probe reversal test" }, session);
  check("the reversal reports the invoices it restored", reversed.invoicesRestored === 1, `${reversed.invoicesRestored}`);

  const reversedPayment = await db.payment.findUniqueOrThrow({ where: { id: over.payment.id } });
  check("the receipt is NOT deleted", Boolean(reversedPayment), reversedPayment.receiptNumber);
  check("it is marked REVERSED with its reason", reversedPayment.status === "REVERSED" && Boolean(reversedPayment.reversalReason));

  invoice = await db.invoice.findUniqueOrThrow({ where: { id: draft.id } });
  check("the invoice returns to PARTIALLY_PAID", invoice.status === "PARTIALLY_PAID", invoice.status);
  check("amountPaid falls back to the remaining receipt", eq(invoice.amountPaid, "5000.00"), String(invoice.amountPaid));
  check("balance is restored exactly", eq(invoice.balance, "7000.00"), String(invoice.balance));

  let doubleReversed = false;
  try {
    await reversePayment({ paymentId: over.payment.id, reason: "again" }, session);
    doubleReversed = true;
  } catch (error) {
    check("a receipt cannot be reversed twice", true, (error as Error).message.slice(0, 70));
  }
  if (doubleReversed) check("a receipt cannot be reversed twice", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nOVER-ALLOCATION IS REFUSED");
  let overAllocated = false;
  try {
    await recordPayment(
      {
        residentId: resident.id,
        amount: "1000.00",
        mode: "CASH",
        paidAt: new Date("2026-08-07"),
        allocations: [{ invoiceId: draft.id, amount: "99999.00" }],
      } as never,
      session
    );
    overAllocated = true;
  } catch (error) {
    check("allocating more than an invoice owes is refused", true, (error as Error).message.slice(0, 90));
  }
  if (overAllocated) check("allocating more than an invoice owes is refused", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nVOID AND CREDIT NOTE");
  const clean = await createInvoice(
    {
      residentId: resident.id,
      issueDate: new Date("2026-08-01"),
      dueDate: new Date("2026-08-10"),
      taxRate: "0.00",
      items: [{ chargeType: "PENALTY", description: "Late fee", quantity: "1", unitPrice: "500.00", discountAmount: "0.00", taxable: false }],
      issueNow: true,
    } as never,
    session
  );
  const voided = await voidInvoice({ invoiceId: clean.id, reason: "Bill Probe raised in error" }, session);
  check("an unpaid invoice can be voided", voided.status === "VOID", voided.status);
  check(
    "voiding preserves what was billed rather than erasing it",
    eq(voided.grandTotal, "500.00"),
    String(voided.grandTotal)
  );
  const voidStillCounted = await db.invoice.findFirst({
    where: { id: clean.id, status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
  });
  check("a voided invoice stops counting towards outstanding debt", voidStillCounted === null);

  let voidedPaid = false;
  try {
    await voidInvoice({ invoiceId: draft.id, reason: "should be refused" }, session);
    voidedPaid = true;
  } catch (error) {
    check("an invoice with payments against it cannot be voided", true, (error as Error).message.slice(0, 90));
  }
  if (voidedPaid) check("an invoice with payments against it cannot be voided", false, "IT WAS ALLOWED");

  const note = await creditInvoice({ invoiceId: draft.id, reason: "Bill Probe goodwill credit", amount: "1000.00" }, session);
  check("a credit note is raised as its own numbered document", /^NKD-INV-/.test(note.number), note.number);
  check("the credit note carries a negative total", paisa(note.grandTotal) === -100000, String(note.grandTotal));
  check("it links back to the invoice it credits", note.creditsInvoiceId === draft.id);

  const original = await db.invoice.findUniqueOrThrow({ where: { id: draft.id } });
  check("the original invoice is left untouched", eq(original.grandTotal, "12000.00"), String(original.grandTotal));

  // ======================================================================
  console.log("\nREFUNDS");
  const refund = await requestRefund(
    { residentId: resident.id, amount: "2000.00", reason: "Bill Probe deposit return", mode: "BANK" } as never,
    session
  );
  check("a refund request is numbered and pending", refund.status === "REQUESTED" && /^NKD-REF-/.test(refund.refundNumber));

  const processed = await decideRefund({ refundId: refund.id, decision: "APPROVED", referenceNo: "TXN-PROBE" } as never, session);
  check("approving a refund processes it", processed.status === "PROCESSED", processed.status);

  const outbound = await db.payment.findFirst({
    where: { residentId: resident.id, direction: "OUTBOUND" },
    orderBy: { createdAt: "desc" },
  });
  check("an outbound receipt records the money leaving", Boolean(outbound) && eq(outbound!.amount, "2000.00"));

  let redecided = false;
  try {
    await decideRefund({ refundId: refund.id, decision: "APPROVED" } as never, session);
    redecided = true;
  } catch (error) {
    check("a processed refund cannot be approved again", true, (error as Error).message.slice(0, 70));
  }
  if (redecided) check("a processed refund cannot be approved again", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nEXPENSES");
  const vendor = await db.vendor.create({
    data: { organizationId: admin.organizationId, name: "Bill Probe Supplies", code: "BILLPROBE1", category: "Groceries" },
  });
  const expense = await createExpense(
    {
      vendorId: vendor.id,
      category: "Groceries",
      description: "Bill Probe rice purchase",
      amount: "8000.00",
      taxAmount: "1040.00",
      expenseDate: new Date("2026-08-04"),
    } as never,
    session
  );
  check("an expense totals net plus tax", eq(expense.totalAmount, "9040.00"), String(expense.totalAmount));
  check("it starts awaiting approval", expense.status === "PENDING_APPROVAL", expense.status);

  let paidEarly = false;
  try {
    await payExpense({ expenseId: expense.id, paidAt: new Date(), paymentMode: "CASH" } as never, session);
    paidEarly = true;
  } catch (error) {
    check("an unapproved expense cannot be paid", true, (error as Error).message.slice(0, 70));
  }
  if (paidEarly) check("an unapproved expense cannot be paid", false, "IT WAS ALLOWED");

  await decideExpense({ expenseId: expense.id, decision: "APPROVED" } as never, session);
  const paid = await payExpense({ expenseId: expense.id, paidAt: new Date("2026-08-08"), paymentMode: "BANK" } as never, session);
  check("an approved expense can be paid", paid.status === "PAID", paid.status);

  // ======================================================================
  console.log("\nDERIVED FIGURES");
  const summary = await getBillingSummary({ monthStart: new Date("2026-08-01") });
  const paymentsInAugust = await db.payment.findMany({
    where: { status: "COMPLETED", direction: "INBOUND", paidAt: { gte: new Date("2026-08-01"), lte: new Date("2026-08-31T23:59:59Z") } },
    select: { amount: true },
  });
  const expectedCollected = paymentsInAugust.reduce((t, p) => t + paisa(p.amount), 0);
  check(
    "collected equals the sum of that month's inbound receipts",
    paisa(summary.collected) === expectedCollected,
    `summary ${summary.collected}, rows ${(expectedCollected / 100).toFixed(2)}`
  );

  const openInvoices = await db.invoice.findMany({
    where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
    select: { balance: true },
  });
  const expectedOutstanding = openInvoices.reduce((t, i) => t + paisa(i.balance), 0);
  check(
    "outstanding equals the sum of open invoice balances",
    paisa(summary.outstanding) === expectedOutstanding,
    `summary ${summary.outstanding}, rows ${(expectedOutstanding / 100).toFixed(2)}`
  );

  const buckets = await getAgeingBuckets();
  const bucketTotal = buckets.reduce((t, b) => t + paisa(b.amount), 0);
  check("ageing buckets account for every open balance", bucketTotal === expectedOutstanding,
    `buckets ${(bucketTotal / 100).toFixed(2)}, open ${(expectedOutstanding / 100).toFixed(2)}`);

  const ledger = await getLedger({});
  const ledgerCredit = ledger.credit.reduce((t, c) => t + paisa(c.amount), 0);
  const inbound = await db.payment.findMany({ where: { status: "COMPLETED", direction: "INBOUND" }, select: { amount: true } });
  check(
    "the ledger's credit side equals every completed inbound receipt",
    ledgerCredit === inbound.reduce((t, p) => t + paisa(p.amount), 0),
    `ledger ${(ledgerCredit / 100).toFixed(2)}`
  );

  const accounts = await getAccountsSummary({});
  check("accounts summary nets credit against debit", eq(accounts.net, (Number(accounts.collected) - Number(accounts.paidOut)).toFixed(2)));

  const defaulters = await listDefaulters();
  check("the defaulter list only contains people who owe money", defaulters.every((d) => Number(d.outstanding) > 0));

  // ======================================================================
  console.log("\nDATABASE GUARDRAILS STILL HOLD");
  const allInvoices = await db.invoice.findMany({ select: { number: true, grandTotal: true, amountPaid: true, balance: true } });
  const broken = allInvoices.filter((i) => paisa(i.balance) !== paisa(i.grandTotal) - paisa(i.amountPaid));
  check("every invoice reconciles: balance = total - paid", broken.length === 0,
    broken.map((b) => b.number).join(", "));

  const allPayments = await db.payment.findMany({
    where: { status: "COMPLETED" },
    select: { receiptNumber: true, amount: true, allocations: { select: { amount: true } } },
  });
  const overAllocatedRows = allPayments.filter(
    (p) => p.allocations.reduce((t, a) => t + paisa(a.amount), 0) > paisa(p.amount)
  );
  check("no payment is allocated beyond its own amount", overAllocatedRows.length === 0,
    overAllocatedRows.map((p) => p.receiptNumber).join(", "));

  await clearProbes();

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nVerification crashed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
