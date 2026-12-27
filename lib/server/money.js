/* ==========================================================================
   MONEY

   All arithmetic happens in integer paisa (1 NPR = 100 paisa). JavaScript
   numbers cannot represent 0.1 exactly, so `0.1 + 0.2 !== 0.3`; doing rent and
   installment maths in floats produces ledgers that are a paisa out and
   invoices whose installments do not add up.

   The wire and database format is a decimal STRING with exactly two places.
   Values only become numbers inside this module, and only as safe integers.

   NPR amounts a hostel handles are far below Number.MAX_SAFE_INTEGER even in
   paisa, so integer arithmetic is exact here.
   ========================================================================== */

const PATTERN = /^-?\d{1,15}(\.\d{1,2})?$/;

/** Parses a decimal string (or number, or Prisma Decimal) into integer paisa. */
export function toPaisa(value) {
  if (value == null) throw new TypeError("Money value is required.");

  const text = typeof value === "string" ? value.trim() : String(value);
  if (!PATTERN.test(text)) {
    throw new TypeError(`Not a valid money value: ${text}`);
  }

  const negative = text.startsWith("-");
  const [whole, fraction = ""] = text.replace("-", "").split(".");
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));

  if (!Number.isSafeInteger(paisa)) {
    throw new RangeError(`Money value is too large to handle exactly: ${text}`);
  }
  return negative ? -paisa : paisa;
}

/** Formats integer paisa back into the canonical two-place decimal string. */
export function fromPaisa(paisa) {
  if (!Number.isSafeInteger(paisa)) {
    throw new RangeError(`Not an exact paisa amount: ${paisa}`);
  }
  const negative = paisa < 0;
  const absolute = Math.abs(paisa);
  const text = `${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
  return negative ? `-${text}` : text;
}

/** Canonicalises any accepted money representation to a two-place string. */
export const money = (value) => fromPaisa(toPaisa(value));

export const add = (...values) => fromPaisa(values.reduce((total, v) => total + toPaisa(v), 0));

export const subtract = (a, b) => fromPaisa(toPaisa(a) - toPaisa(b));

/** Multiplies money by a plain count (quantity, months). Rounds half-up. */
export function multiply(value, factor) {
  const exact = toPaisa(value) * factor;
  return fromPaisa(Math.round(exact));
}

/** Applies a percentage, e.g. 13 for Nepal VAT. Rounds half-up. */
export function percentOf(value, percent) {
  return fromPaisa(Math.round((toPaisa(value) * percent) / 100));
}

export const compare = (a, b) => {
  const left = toPaisa(a);
  const right = toPaisa(b);
  return left === right ? 0 : left < right ? -1 : 1;
};

export const isZero = (value) => toPaisa(value) === 0;
export const isPositive = (value) => toPaisa(value) > 0;
export const isNegative = (value) => toPaisa(value) < 0;

export const sum = (values) => fromPaisa(values.reduce((total, v) => total + toPaisa(v), 0));

export const ZERO = "0.00";

/**
 * Splits an amount into `count` installments that sum EXACTLY back to it.
 *
 * Dividing 10,000 by 3 gives 3,333.33 three times, which is 9,999.99 - a paisa
 * short. The remainder is therefore distributed one paisa at a time across the
 * earliest installments, so the ladder always reconciles to the invoice total.
 *
 * @returns {string[]} exactly `count` two-place decimal strings
 */
export function splitEvenly(total, count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError("Installment count must be a positive integer.");
  }

  const totalPaisa = toPaisa(total);
  const base = Math.trunc(totalPaisa / count);
  let remainder = totalPaisa - base * count;

  return Array.from({ length: count }, () => {
    const extra = remainder > 0 ? 1 : remainder < 0 ? -1 : 0;
    remainder -= extra;
    return fromPaisa(base + extra);
  });
}

/**
 * Raised when a set of parts does not sum to its whole.
 *
 * Named so the API boundary can translate it into a 409 RULE_VIOLATION with the
 * message intact. Thrown as a plain Error subclass rather than an AppError so
 * this module stays free of any server dependency and remains unit-testable on
 * its own.
 */
export class ReconciliationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ReconciliationError";
  }
}

/**
 * Asserts a set of parts sums exactly to the whole.
 * Used before writing any installment ladder or allocation set.
 *
 * @throws {ReconciliationError} with the discrepancy, when they do not
 */
export function assertReconciles(parts, whole, label = "Installments") {
  const partsTotal = parts.reduce((total, p) => total + toPaisa(p), 0);
  const wholeTotal = toPaisa(whole);
  if (partsTotal !== wholeTotal) {
    throw new ReconciliationError(
      `${label} do not reconcile: parts total ${fromPaisa(partsTotal)} but the amount is ${fromPaisa(wholeTotal)} ` +
        `(out by ${fromPaisa(partsTotal - wholeTotal)}).`
    );
  }
}

/**
 * Applies `available` against a list of debts, largest-priority first.
 * Returns the allocation per debt plus whatever is left unapplied.
 */
export function allocate(available, debts) {
  let remaining = toPaisa(available);
  const allocations = [];

  for (const debt of debts) {
    if (remaining <= 0) break;
    const owed = toPaisa(debt.balance);
    if (owed <= 0) continue;
    const applied = Math.min(remaining, owed);
    allocations.push({ ...debt, applied: fromPaisa(applied) });
    remaining -= applied;
  }

  return { allocations, unallocated: fromPaisa(remaining) };
}
