import "server-only";
import { config } from "@/server/config";
import { db } from "@/server/db";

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

export const fiscalYearScope = () => config.numberScope;

/**
 * Allocates the next number for a sequence.
 *
 * @param {object} tx              PostgreSQL transaction client - required
 * @param {object} params
 * @param {string} params.organizationId
 * @param {string} params.key      a SequenceKey
 * @param {string} [params.scope]  defaults to the current fiscal year
 * @returns {Promise<string>} e.g. "NKD-INV-2083-84-0007"
 */
export async function nextNumber(tx, { organizationId, key, scope }) {
  if (!tx?.sql) {
    throw new Error("nextNumber requires a transaction client so the sequence row stays locked.");
  }

  const resolvedScope = scope ?? fiscalYearScope();

  /* Lock the row for the rest of the transaction. A concurrent allocation for
     the same sequence blocks here rather than racing us to the same value. */
  const locked = await tx.sql`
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
    const [template] = await tx.rows`
      SELECT prefix, padding FROM "NumberSequence"
      WHERE "organizationId" = ${organizationId} AND key = ${key}
      ORDER BY "createdAt", id LIMIT 1`;
    if (!template) throw new Error("Missing document sequence configuration");
    await tx.rows`
      INSERT INTO "NumberSequence" (id, "organizationId", key, scope, prefix, padding, "nextValue", "updatedAt")
      VALUES (gen_random_uuid()::text, ${organizationId}, ${key}, ${resolvedScope}, ${template.prefix}, ${template.padding}, 1, now())
      ON CONFLICT DO NOTHING`;
    const reread = await tx.sql`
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
  await tx.rows`UPDATE "NumberSequence" SET "nextValue" = ${value + 1}, "updatedAt" = now() WHERE id = ${row.id}`;

  const serial = String(value).padStart(Number(row.padding) || 4, "0");
  return [row.prefix, resolvedScope, serial].filter(Boolean).join("-");
}

/** Peeks at the next number without consuming it. For previews only. */
export async function peekNumber({ organizationId, key, scope }) {
  const resolvedScope = scope ?? fiscalYearScope();
  const [row] = await db.rows`SELECT prefix, "nextValue", padding FROM "NumberSequence"
    WHERE "organizationId" = ${organizationId} AND key = ${key} AND scope = ${resolvedScope}`;
  if (!row) return null;
  const serial = String(row.nextValue).padStart(row.padding || 4, "0");
  return [row.prefix, resolvedScope, serial].filter(Boolean).join("-");
}
