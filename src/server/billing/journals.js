import "server-only";
import { z } from "zod";
import { sessionHas } from "@/server/auth";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db";
import { conflict, forbidden, ruleViolation } from "@/server/result";

function scope(session, permission) {
  if (!sessionHas(session, permission) || !session.user.hostelId || !session.user.organizationId) throw forbidden();
  return session.user;
}

// Internal only. The transaction caller must select the approved posting flow.
// Neither account IDs nor journal amounts are accepted from a browser.
export async function postInvoiceJournal(tx, command, session) {
  const user = scope(session, "journal.post");
  const { invoiceId, idempotencyKey } = z.object({
    invoiceId: z.string().min(1).max(40), idempotencyKey: z.uuid(),
  }).strict().parse(command);
  const [source] = await tx.sql`
    SELECT i."grandTotal" AS total, i."issueDate" AS day, o.currency
    FROM "Invoice" i JOIN "Stay" s ON s.id = i."stayId"
    JOIN "Hostel" h ON h.id = s."hostelId" JOIN "Organization" o ON o.id = h."organizationId"
    WHERE i.id = ${invoiceId} AND h.id = ${user.hostelId} AND o.id = ${user.organizationId}
      AND i.status IN ('ISSUED','OVERDUE','PARTIALLY_PAID','PAID') AND i."grandTotal" > 0
    FOR UPDATE OF i`;
  if (!source) throw ruleViolation("Select a posted invoice in the current hostel.");
  const [existing] = await tx.sql`SELECT id, request_key, actor_id FROM hms_journal WHERE invoice_id = ${invoiceId}`;
  if (existing) {
    if (existing.request_key !== idempotencyKey || existing.actor_id !== user.id) throw conflict("Invoice already posted.");
    return existing.id;
  }
  const [rule] = await tx.sql`SELECT r.* FROM hms_invoice_posting_rule r
    WHERE r.hostel_id = ${user.hostelId} AND r.organization_id = ${user.organizationId}
      AND r.effective_from <= ${source.day}
      AND NOT EXISTS (SELECT FROM "InvoiceItem" WHERE "invoiceId" = ${invoiceId} AND "chargeType" <> r.category)
    ORDER BY r.effective_from DESC LIMIT 1 FOR SHARE`;
  if (!rule?.active) throw ruleViolation("No approved posting rule for this invoice.");
  const [{ id }] = await tx.sql`INSERT INTO hms_journal
    (organization_id, hostel_id, source_type, invoice_id, business_date, currency, actor_id, rule_id, request_key)
    VALUES (${user.organizationId}, ${user.hostelId}, 'INVOICE_ISSUE', ${invoiceId}, ${source.day},
      ${source.currency}, ${user.id}, ${rule.id}, ${idempotencyKey}) RETURNING id`;
  await tx.sql`INSERT INTO hms_journal_line (journal_id, account_id, debit, credit) VALUES
    (${id}, ${rule.debit_account}, ${source.total}, 0), (${id}, ${rule.credit_account}, 0, ${source.total})`;
  await recordAudit({ tx, session, action: "CREATE", entity: "Journal", entityId: id,
    summary: "Posted invoice journal", metadata: { invoiceId, ruleId: rule.id, requestId: idempotencyKey } });
  return id;
}

export function trialBalance(asOf, session) {
  const user = scope(session, "accounts.ledger.view");
  const day = z.iso.date().parse(asOf);
  return db.sql`SELECT a.code, a.label, j.currency, sum(l.debit)::text AS debit, sum(l.credit)::text AS credit,
    (sum(l.debit) - sum(l.credit))::text AS balance
    FROM hms_journal j JOIN hms_journal_line l ON l.journal_id = j.id JOIN hms_account a ON a.id = l.account_id
    WHERE j.organization_id = ${user.organizationId} AND j.hostel_id = ${user.hostelId}
      AND j.business_date <= ${day} GROUP BY a.code, a.label, j.currency ORDER BY a.code`;
}
