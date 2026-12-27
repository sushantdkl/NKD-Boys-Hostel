import { test } from "node:test";
import assert from "node:assert/strict";
import {
  add,
  allocate,
  assertReconciles,
  compare,
  fromPaisa,
  money,
  multiply,
  percentOf,
  splitEvenly,
  subtract,
  sum,
  toPaisa,
} from "./money.js";

/* Run with: npm test */

test("parses and formats without float drift", () => {
  assert.equal(toPaisa("12000.00"), 1_200_000);
  assert.equal(toPaisa("0.01"), 1);
  assert.equal(toPaisa("0.1"), 10);
  assert.equal(toPaisa(12000), 1_200_000);
  assert.equal(fromPaisa(1_200_000), "12000.00");
  assert.equal(money("9.5"), "9.50");
  assert.equal(money("-250"), "-250.00");
});

test("rejects values that are not money", () => {
  assert.throws(() => toPaisa("12.345"), TypeError);
  assert.throws(() => toPaisa("abc"), TypeError);
  assert.throws(() => toPaisa(""), TypeError);
  assert.throws(() => toPaisa(null), TypeError);
});

test("addition is exact where floats are not", () => {
  // 0.1 + 0.2 === 0.30000000000000004 in float arithmetic.
  assert.equal(add("0.10", "0.20"), "0.30");
  assert.equal(add("12000.00", "7500.50", "0.50"), "19501.00");
  assert.equal(subtract("12000.00", "3333.33"), "8666.67");
  assert.equal(sum(["1.11", "2.22", "3.33"]), "6.66");
});

test("multiplication and percentages round half-up", () => {
  assert.equal(multiply("12000.00", 3), "36000.00");
  assert.equal(multiply("0.05", 3), "0.15");
  // Nepal VAT.
  assert.equal(percentOf("12000.00", 13), "1560.00");
  assert.equal(percentOf("100.05", 13), "13.01");
});

test("comparison works on magnitude, not string order", () => {
  assert.equal(compare("100.00", "99.99"), 1);
  assert.equal(compare("9.00", "10.00"), -1);
  assert.equal(compare("10.00", "10.00"), 0);
});

test("splitEvenly always reconciles to the total", () => {
  // The case that motivates integer paisa: 10,000 / 3.
  const three = splitEvenly("10000.00", 3);
  assert.deepEqual(three, ["3333.34", "3333.33", "3333.33"]);
  assert.equal(sum(three), "10000.00");

  // Every count from 1 to 24, over a range of awkward totals.
  for (const total of ["10000.00", "12345.67", "0.03", "99999.99", "1.00", "7.77"]) {
    for (let count = 1; count <= 24; count += 1) {
      const parts = splitEvenly(total, count);
      assert.equal(parts.length, count, `${total} into ${count}`);
      assert.equal(sum(parts), total, `${total} into ${count} must reconcile`);
    }
  }
});

test("splitEvenly handles totals smaller than the installment count", () => {
  const parts = splitEvenly("0.03", 5);
  assert.deepEqual(parts, ["0.01", "0.01", "0.01", "0.00", "0.00"]);
  assert.equal(sum(parts), "0.03");
});

test("assertReconciles catches a ladder that does not add up", () => {
  assert.doesNotThrow(() => assertReconciles(["5000.00", "5000.00"], "10000.00"));
  assert.throws(
    () => assertReconciles(["3333.33", "3333.33", "3333.33"], "10000.00"),
    /do not reconcile.*out by -0\.01/s
  );
});

test("allocate applies payment across debts and reports the remainder", () => {
  const { allocations, unallocated } = allocate("15000.00", [
    { id: "a", balance: "12000.00" },
    { id: "b", balance: "5000.00" },
  ]);
  assert.deepEqual(
    allocations.map((a) => [a.id, a.applied]),
    [["a", "12000.00"], ["b", "3000.00"]]
  );
  assert.equal(unallocated, "0.00");
});

test("allocate leaves an overpayment unapplied rather than inventing debt", () => {
  const { allocations, unallocated } = allocate("20000.00", [{ id: "a", balance: "12000.00" }]);
  assert.equal(allocations.length, 1);
  assert.equal(allocations[0].applied, "12000.00");
  assert.equal(unallocated, "8000.00");
});

test("allocate skips settled debts", () => {
  const { allocations } = allocate("1000.00", [
    { id: "settled", balance: "0.00" },
    { id: "open", balance: "500.00" },
  ]);
  assert.deepEqual(allocations.map((a) => a.id), ["open"]);
});
