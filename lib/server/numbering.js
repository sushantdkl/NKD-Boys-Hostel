import "server-only";
import { db } from "@/lib/db";

/* ==========================================================================
   DOCUMENT NUMBERING

   Invoice and receipt numbers must be gap-free and unique, and must not be
   guessable-by-collision under concurrency. Allocation therefore:

     1. runs inside the caller's transaction,
     2. locks the NumberSequence row with SELECT ... FOR UPDATE,
     3. increments and returns the formatted number.

   Because the lock is held until the caller's transaction commits, two
   concurrent invoices can never receive the same number; the second waits.

   ALWAYS pass the transaction client. Allocating outside the transaction that
   writes the document would burn a number on rollback, leaving a gap.
   ========================================================================== */

/** Sequence keys. Keep in step with the seed. */
export const SequenceKey = {
  RESIDENT: "RESIDENT",
  STAY: "STAY",
  INVOICE: "INVOICE",
  RECEIPT: "RECEIPT",
  REFUND: "REFUND",
  PURCHASE_ORDER: "PURCHASE_ORDER",
  EXPENSE: "EXPENSE",
  COMPLAINT: "COMPLAINT",
  MAINTENANCE: "MAINTENANCE",
  LEAVE: "LEAVE",
  LAUNDRY: "LAUNDRY",
  ASSET: "ASSET",
  DAMAGE: "DAMAGE",
  STAFF: "STAFF",
  PAYROLL: "PAYROLL",
};

/**
 * Nepali fiscal year for a date, as "2083-84".
 *
 * The Nepali fiscal year starts on 1 Shrawan, which falls on 16 or 17 July in
 * the Gregorian calendar. 16 July is used as the boundary; a full BS calendar
 * conversion is not warranted for a year label.
 */
export function fiscalYearScope(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const afterShrawan1 = month > 7 || (month === 7 && day >= 16);

  /* AD 2026 maps to BS 2082/83; +57 before mid-July, +57 after with the label
     rolling forward. */
  const bsStart = afterShrawan1 ? year + 57 : year + 56;
  const bsEnd = String((bsStart + 1) % 100).padStart(2, "0");
  return `${bsStart}-${bsEnd}`;
}

/**
 * Allocates the next number for a sequence.
 *
 * @param {object} tx              Prisma transaction client - required
 * @param {object} params
 * @param {string} params.organizationId
 * @param {string} params.key      a SequenceKey
 * @param {string} [params.scope]  defaults to the current fiscal year
 * @returns {Promise<string>} e.g. "NKD-INV-2083-84-0007"
 */
export async function nextNumber(tx, { organizationId, key, scope }) {
  if (!tx?.$queryRaw) {
    throw new Error("nextNumber requires a transaction client so the sequence row stays locked.");
  }

  const resolvedScope = scope ?? fiscalYearScope();

  /* Lock the row for the rest of the transaction. A concurrent allocation for
     the same sequence blocks here rather than racing us to the same value. */
  const locked = await tx.$queryRaw`
    SELECT "id", "prefix", "nextValue", "padding"
    FROM "NumberSequence"
    WHERE "organizationId" = ${organizationId}
      AND "key" = ${key}
      AND "scope" = ${resolvedScope}
    FOR UPDATE
  `;

  let row = locked[0];

  /* First document of a new fiscal year: create the sequence, then re-read it
     under lock so the create/allocate pair is still serialised. */
  if (!row) {
    const template = await tx.numberSequence.findFirst({
      where: { organizationId, key },
      orderBy: { createdAt: "asc" },
    });
    await tx.numberSequence.create({
      data: {
        organizationId,
        key,
        scope: resolvedScope,
        prefix: template?.prefix ?? `NKD-${key.slice(0, 3)}`,
        padding: template?.padding ?? 4,
        nextValue: 1,
      },
    });
    const reread = await tx.$queryRaw`
      SELECT "id", "prefix", "nextValue", "padding"
      FROM "NumberSequence"
      WHERE "organizationId" = ${organizationId}
        AND "key" = ${key}
        AND "scope" = ${resolvedScope}
      FOR UPDATE
    `;
    row = reread[0];
  }

  const value = Number(row.nextValue);
  await tx.numberSequence.update({
    where: { id: row.id },
    data: { nextValue: value + 1 },
  });

  const serial = String(value).padStart(Number(row.padding) || 4, "0");
  return [row.prefix, resolvedScope, serial].filter(Boolean).join("-");
}

/** Peeks at the next number without consuming it. For previews only. */
export async function peekNumber({ organizationId, key, scope }) {
  const resolvedScope = scope ?? fiscalYearScope();
  const row = await db.numberSequence.findUnique({
    where: { organizationId_key_scope: { organizationId, key, scope: resolvedScope } },
  });
  if (!row) return null;
  const serial = String(row.nextValue).padStart(row.padding || 4, "0");
  return [row.prefix, resolvedScope, serial].filter(Boolean).join("-");
}
