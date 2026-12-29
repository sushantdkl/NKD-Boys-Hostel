import "./guard.mjs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { db } from "../../src/server/db/index.js";
import { totalInvoice, createInvoice, issueInvoice, creditInvoice } from "../../src/server/billing/invoices.js";
import { recordPayment, reversePayment, requestRefund, decideRefund } from "../../src/server/billing/payments.js";

async function oneWinner(operations: Promise<unknown>[]) {
  const results = await Promise.allSettled(operations);
  const winners = results.filter(r => r.status === "fulfilled");
  assert.equal(winners.length, 1, JSON.stringify(results));
  const loser = results.find(r => r.status === "rejected");
  assert.equal(loser?.reason.code, "RULE_VIOLATION");
  return winners[0].value;
}

try {
  assert.equal(totalInvoice([{ unitPrice: "1.00", quantity: "1.005" }]).grandTotal, "1.01");
  const user = await db.user.findFirstOrThrow();
  const maker = { user };
  const checker = { user: await db.user.create({ data: {
    organizationId: user.organizationId, email: "finance@example.test", fullName: "Checker",
    passwordHash: user.passwordHash, roleId: user.roleId,
  } }) };
  const resident = await db.resident.create({ data: {
    fullName: "Finance Fixture", phone: "+9779812080001", code: "FIN-001", status: "ACTIVE",
  } });
  const residentId = resident.id;
  const draft = await createInvoice({
    residentId, issueDate: new Date(), dueDate: new Date(), taxRate: "0.00",
    items: [{ chargeType: "RENT", quantity: "1", unitPrice: "100.00", description: "Fixture" }],
  }, maker);
  const invoiceId = draft.id;
  await oneWinner([issueInvoice({ invoiceId }, maker), issueInvoice({ invoiceId }, maker)]);
  await assert.rejects(db.invoice.update({ where: { id: invoiceId }, data: { number: "rewrite" } }), { code: "23514" });
  const pay = {
    residentId, amount: "70.00", paidAt: new Date(), mode: "CASH",
    allocations: [{ invoiceId, amount: "70.00" }], idempotencyKey: randomUUID(),
  };
  const [a,b] = await Promise.all([recordPayment(pay, maker), recordPayment(pay, maker)]);
  assert.deepEqual(a,b);
  assert.equal(await db.payment.count(),1);
  await assert.rejects(recordPayment({ ...pay, amount: "75.00" }, maker), { code: "CONFLICT" });
  await assert.rejects(db.payment.update({ where: { id: a.payment.id }, data: { mode: "BANK" } }), { code: "23514" });
  await creditInvoice({ invoiceId, amount: "10.00", reason: "Test adjustment" }, maker);
  const invoice = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  assert.equal(invoice.balance,"20");
  assert.equal(invoice.amountPaid,"70");
  assert.equal(invoice.creditedAmount,"10");
  const post = () => recordPayment({ ...pay, amount: "20.00", allocations: [{ invoiceId, amount: "20.00" }], idempotencyKey: randomUUID() }, maker);
  await oneWinner([post(), post()]);
  const advance = await recordPayment({ ...pay, amount: "50.00", allocations: [], idempotencyKey: randomUUID() }, maker);
  const paymentId = advance.payment.id;
  const claim = () => requestRefund({
    paymentId, residentId, amount: "40.00", reason: "Unused credit", mode: "CASH", idempotencyKey: randomUUID(),
  }, maker);
  const refund = await oneWinner([claim(), claim()]);
  const decision = { refundId: refund.id, decision: "APPROVED", idempotencyKey: randomUUID() };
  await assert.rejects(decideRefund(decision, maker), /Another authorized/);
  await oneWinner([decideRefund(decision, checker), decideRefund({ ...decision, idempotencyKey: randomUUID() }, checker)]);
  assert.equal(await db.payment.count({ where: { direction: "OUTBOUND" } }), 1);
  assert.equal((await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).unallocatedAmount, "10");
  await assert.rejects(claim(), /exceeds/);
  await assert.rejects(reversePayment({ paymentId, reason: "Already refunded", idempotencyKey: randomUUID() }, checker), /refund/);
  const reversal = { paymentId: a.payment.id, reason: "Reversal fixture", idempotencyKey: randomUUID() };
  await assert.rejects(reversePayment(reversal, maker), /Another authorized/);
  await reversePayment(reversal, checker);
  assert.equal(await db.paymentAllocation.count({ where: { paymentId: a.payment.id } }), 1);
  assert.equal((await db.invoice.findUniqueOrThrow({ where: { id: invoiceId } })).balance, "70");
  console.log("Finance concurrency, idempotency, credit, independent approval and reversal checks passed.");
} finally {
  await db.close();
}
