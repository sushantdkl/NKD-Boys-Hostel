import "./guard.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../../src/server/db/index.js";
import { createInvoice } from "../../src/server/billing/invoices.js";
import { postInvoiceJournal, trialBalance } from "../../src/server/billing/journals.js";

try {
  const actor = await db.user.findFirstOrThrow();
  const org = actor.organizationId;
  const hostel = await db.hostel.findFirstOrThrow();
  const session = { user: { id: actor.id, organizationId: org, hostelId: hostel.id },
    permissions: new Set(["journal.post", "accounts.ledger.view"]) };
  const resident = await db.resident.create({ data: {
    code: "JRN-1", fullName: "Journal Fixture", phone: "+9779812086001",
  } });
  const day = new Date("2026-08-01");
  const stay = await db.stay.create({ data: {
    code: "JRN-STAY", residentId: resident.id, hostelId: hostel.id, admissionDate: day, monthlyRent: "100.01",
  } });
  const invoice = await createInvoice({ stayId: stay.id, issueNow: true, issueDate: day,
    dueDate: day, taxRate: "0.00", items: [{ chargeType: "RENT", quantity: "1", unitPrice: "100.01", description: "Fixture" }],
  }, session);
  const command = { invoiceId: invoice.id, idempotencyKey: randomUUID() };
  const post = () => db.transaction(tx => postInvoiceJournal(tx, command, session));
  await assert.rejects(post(), /No approved posting rule/);
  await assert.rejects(db.transaction(tx => postInvoiceJournal(tx, command, { ...session, permissions: new Set() })),
    { code: "FORBIDDEN" });
  const [ar] = await db.sql`INSERT INTO hms_account(organization_id, code, label, kind)
    VALUES (${org}, 'A1', 'Fixture receivable', 'ASSET') RETURNING id`;
  const [income] = await db.sql`INSERT INTO hms_account(organization_id, code, label, kind)
    VALUES (${org}, 'B1', 'Fixture revenue', 'INCOME') RETURNING id`;
  const [rule] = await db.sql`INSERT INTO hms_invoice_posting_rule
    (organization_id, hostel_id, category, debit_account, credit_account, approved_by, approval_reference, effective_from, active)
    VALUES (${org}, ${hostel.id}, 'RENT', ${ar.id}, ${income.id}, ${actor.id}, 'test fixture only', '2026-08-01', true)
    RETURNING id`;
  async function insertHeader(tx) {
    const [journal] = await tx.sql`INSERT INTO hms_journal
      (organization_id, hostel_id, source_type, invoice_id, business_date, currency, actor_id, rule_id, request_key)
      VALUES (${org}, ${hostel.id}, 'INVOICE_ISSUE', ${invoice.id}, '2026-08-01', 'NPR', ${actor.id}, ${rule.id}, gen_random_uuid())
      RETURNING id`;
    return journal.id;
  }
  await assert.rejects(db.transaction(async tx => {
    const id = await insertHeader(tx);
    await tx.sql`INSERT INTO hms_journal_line(journal_id,account_id,debit,credit) VALUES
      (${id},${ar.id},100.01,0),(${id},${income.id},0,100.00)`;
  }), /does not reconcile/);
  assert.deepEqual(await trialBalance("2026-08-01", session), []);
  const [one, two] = await Promise.all([post(),post()]);
  assert.equal(one, two);
  await assert.rejects(db.transaction(insertHeader), { code: "23505" });
  await assert.rejects(db.sql`DELETE FROM hms_journal_line WHERE journal_id = ${one}`, { code: "23514" });
  assert.deepEqual(await trialBalance("2026-07-31", session), []);
  const rows = await trialBalance("2026-08-01", session);
  assert.deepEqual(rows.map(r => [r.code,r.debit,r.credit,r.balance]), [
    ["A1","100.01","0.00","100.01"], ["B1","0.00","100.01","-100.01"],
  ]);
  assert.equal(await db.auditLog.count({ where: { entity: "Journal", entityId: one } }),1);
  console.log("Journal checks passed. Fixture trial balance NPR 100.01 debit and credit.");
} finally {
  await db.close();
}
