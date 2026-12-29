import { test } from "node:test";
import assert from "node:assert/strict";
import * as billing from "./billing.js";
import { checkbox, money, positiveMoney } from "./common.js";

/* Run with: npm test */

test("every billing schema is constructible", () => {
  /* This whole file once failed to load because `createInvoiceSchema` was built
     with `.innerType()`, which Zod 4 removed from refined schemas. The throw
     happened at import time, so every billing server action returned a 500
     before it ran a single line of its own. A smoke test of the module's
     exports is the cheapest possible guard against that class of mistake. */
  const exported = Object.keys(billing);
  assert.ok(exported.length > 15, `expected the full set of schemas, got ${exported.length}`);
  for (const [name, schema] of Object.entries(billing)) {
    assert.equal(typeof schema.parse, "function", `${name} is not a usable schema`);
  }
});

test("createInvoiceSchema accepts a minimal invoice and fills defaults", () => {
  const parsed = billing.createInvoiceSchema.parse({
    issueDate: "2026-08-01",
    dueDate: "2026-08-10",
    items: [{ chargeType: "RENT", description: "August rent", unitPrice: "12000.00" }],
  });
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.taxRate, "0.00");
  assert.equal(parsed.issueNow, false);
  assert.equal(parsed.items[0].quantity, "1");
  assert.equal(parsed.items[0].discountAmount, "0.00");
});

test("createInvoiceSchema refuses a due date before the issue date", () => {
  assert.throws(() =>
    billing.createInvoiceSchema.parse({
      issueDate: "2026-08-10",
      dueDate: "2026-08-01",
      items: [{ chargeType: "RENT", description: "Rent", unitPrice: "1.00" }],
    })
  );
});

test("createInvoiceSchema requires at least one line", () => {
  assert.throws(() =>
    billing.createInvoiceSchema.parse({ issueDate: "2026-08-01", dueDate: "2026-08-10", items: [] })
  );
});

test("updateDraftInvoiceSchema is a partial that still demands an invoice id", () => {
  const parsed = billing.updateDraftInvoiceSchema.parse({ invoiceId: "abc123", notes: "revised" });
  assert.equal(parsed.invoiceId, "abc123");
  assert.equal(parsed.notes, "revised");
  assert.throws(() => billing.updateDraftInvoiceSchema.parse({ notes: "no id" }));
});

test("money stays a decimal string and never becomes a float", () => {
  const parsed = billing.recordPaymentSchema.parse({ idempotencyKey: crypto.randomUUID(),
    residentId: "abc",
    amount: "5428.57",
    paidAt: "2026-08-05",
  });
  assert.equal(parsed.amount, "5428.57");
  assert.equal(typeof parsed.amount, "string");
  assert.equal(parsed.mode, "CASH");
  assert.deepEqual(parsed.allocations, []);
});

test("a payment of zero or less is refused", () => {
  assert.throws(() => billing.recordPaymentSchema.parse({ idempotencyKey: crypto.randomUUID(), residentId: "a", amount: "0.00", paidAt: "2026-08-05" }));
  assert.throws(() => billing.recordPaymentSchema.parse({ idempotencyKey: crypto.randomUUID(), residentId: "a", amount: "-100.00", paidAt: "2026-08-05" }));
});

test("reversal and void demand a real reason, not a shrug", () => {
  assert.throws(() => billing.reversePaymentSchema.parse({ idempotencyKey: crypto.randomUUID(), paymentId: "a", reason: "x" }));
  assert.throws(() => billing.voidInvoiceSchema.parse({ invoiceId: "a", reason: "" }));
  assert.doesNotThrow(() => billing.voidInvoiceSchema.parse({ invoiceId: "a", reason: "Raised against the wrong resident." }));
});

test("an instalment plan needs at least two instalments", () => {
  assert.throws(() =>
    billing.paymentPlanSchema.parse({ invoiceId: "a", type: "INSTALLMENT", installmentCount: 1, firstDueDate: "2026-08-05" })
  );
  assert.doesNotThrow(() =>
    billing.paymentPlanSchema.parse({ invoiceId: "a", type: "ONE_SHOT", installmentCount: 1, firstDueDate: "2026-08-05" })
  );
});

test("vendor PAN must be a 9-digit Nepal number", () => {
  assert.throws(() => billing.vendorSchema.parse({ name: "Acme", code: "ACME", panNo: "12345" }));
  assert.doesNotThrow(() => billing.vendorSchema.parse({ name: "Acme", code: "ACME", panNo: "601234567" }));
});

test("shared money primitives reject imprecise input", () => {
  assert.throws(() => money.parse("12.345"), undefined, "three decimal places is not money");
  assert.equal(money.parse(12000), "12000.00");
  assert.equal(positiveMoney.parse("0.01"), "0.01");
  assert.throws(() => positiveMoney.parse("0.00"));
});

test("checkbox reads form values the way forms actually send them", () => {
  assert.equal(checkbox.parse("false"), false);
  assert.equal(checkbox.parse(undefined), false);
  assert.equal(checkbox.parse("on"), true);
});

test("noncash collection requires evidence and an idempotency key", () => {
  const input = { residentId: "abc", amount: "1.00", paidAt: "2026-08-05", mode: "QR" };
  assert.throws(() => billing.recordPaymentSchema.parse({ ...input, referenceNo: "QR-1" }));
  assert.throws(() => billing.recordPaymentSchema.parse({ ...input, idempotencyKey: crypto.randomUUID() }));
  assert.doesNotThrow(() => billing.recordPaymentSchema.parse({
    ...input, referenceNo: "QR-1", idempotencyKey: crypto.randomUUID(),
  }));
});

test("refund needs the original receipt", () => {
  const input = { residentId: "abc", amount: "1.00", reason: "Unused advance", idempotencyKey: crypto.randomUUID() };
  assert.throws(() => billing.refundSchema.parse(input));
  assert.doesNotThrow(() => billing.refundSchema.parse({ ...input, paymentId: "receipt" }));
});
