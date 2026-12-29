-- Apply in one transaction. Historic credits and processed refunds need reconciliation first.
DO $$
BEGIN
  IF EXISTS (SELECT FROM "Invoice" WHERE "creditsInvoiceId" IS NOT NULL)
     OR EXISTS (SELECT FROM "Refund" WHERE status IN ('APPROVED','PROCESSED')) THEN
    RAISE EXCEPTION 'Reconcile historical credit notes and refunds with finance before applying 030';
  END IF;
END $$;

ALTER TABLE "Invoice"
  ADD COLUMN "creditedAmount" numeric(14,2) NOT NULL DEFAULT 0,
  DROP CONSTRAINT "Invoice_balance_reconciles",
  ADD CONSTRAINT "Invoice_credit_reconciles" CHECK (
    balance = "grandTotal" - "amountPaid" - "creditedAmount" AND "creditedAmount" >= 0
    AND (("creditsInvoiceId" IS NULL AND balance >= 0)
      OR ("creditsInvoiceId" IS NOT NULL AND "grandTotal" < 0 AND "amountPaid" = 0 AND "creditedAmount" = 0))
  );

CREATE TABLE "FinanceCommand" (
  "organizationId" text NOT NULL REFERENCES "Organization"(id),
  operation text NOT NULL,
  key text NOT NULL,
  "actorId" text NOT NULL REFERENCES "User"(id),
  fingerprint text NOT NULL,
  result jsonb NOT NULL,
  status text NOT NULL DEFAULT 'COMMITTED' CHECK (status = 'COMMITTED'),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("organizationId", operation, key)
);
CREATE TABLE "RefundDisbursement" (
  "refundId" text PRIMARY KEY REFERENCES "Refund"(id),
  "paymentId" text UNIQUE NOT NULL REFERENCES "Payment"(id)
);
CREATE INDEX "Refund_source_status" ON "Refund" ("paymentId", status);
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_requires_checker" CHECK (
  status NOT IN ('APPROVED','PROCESSED') OR
  ("requestedById" IS NOT NULL AND "approvedById" IS NOT NULL AND "requestedById" <> "approvedById" AND "paymentId" IS NOT NULL)
);
CREATE FUNCTION finance_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Posted % records are immutable', TG_TABLE_NAME USING ERRCODE = '23514';
END $$;
CREATE TRIGGER immutable_allocations BEFORE UPDATE OR DELETE ON "PaymentAllocation"
FOR EACH ROW EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_disbursements BEFORE UPDATE OR DELETE ON "RefundDisbursement"
FOR EACH ROW EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_commands BEFORE UPDATE OR DELETE ON "FinanceCommand"
FOR EACH ROW EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_refunds BEFORE UPDATE OR DELETE ON "Refund"
FOR EACH ROW WHEN (OLD.status <> 'REQUESTED') EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_payment_delete BEFORE DELETE ON "Payment"
FOR EACH ROW WHEN (OLD.status IN ('COMPLETED','REVERSED')) EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_payment_values BEFORE UPDATE OF amount, mode, "paidAt", "receiptNumber", "receivedById",
  "residentId", direction, "referenceNo", "proofFileId" ON "Payment"
FOR EACH ROW WHEN (OLD.status IN ('COMPLETED','REVERSED')) EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_invoice_delete BEFORE DELETE ON "Invoice"
FOR EACH ROW WHEN (OLD.status <> 'DRAFT') EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER immutable_invoice_values BEFORE UPDATE OF number, "residentId", "stayId", "issueDate", "dueDate",
  "periodStart", "periodEnd", subtotal, "discountTotal", "taxableAmount", "taxRate", "taxTotal", "grandTotal",
  "issuedAt", "issuedById", "creditsInvoiceId" ON "Invoice"
FOR EACH ROW WHEN (OLD.status <> 'DRAFT') EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER invoice_no_reopen BEFORE UPDATE OF status ON "Invoice"
FOR EACH ROW WHEN (OLD.status <> 'DRAFT' AND NEW.status = 'DRAFT') EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER payment_no_reopen BEFORE UPDATE OF status ON "Payment"
FOR EACH ROW WHEN (OLD.status = 'REVERSED' OR (OLD.status = 'COMPLETED' AND NEW.status NOT IN ('COMPLETED','REVERSED')))
EXECUTE FUNCTION finance_immutable();

CREATE FUNCTION guard_posted_line() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM "Invoice" WHERE id = OLD."invoiceId" AND status <> 'DRAFT' FOR UPDATE) THEN
    RAISE EXCEPTION 'Issued lines are immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW."invoiceId" <> OLD."invoiceId" THEN RAISE EXCEPTION 'Cannot move invoice lines'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER immutable_invoice_lines BEFORE UPDATE OR DELETE ON "InvoiceItem"
FOR EACH ROW EXECUTE FUNCTION guard_posted_line();

-- Compare each final receipt to the locked source. All money columns use numeric.
CREATE FUNCTION reconcile_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  source "Payment"%ROWTYPE;
  refunded numeric;
  allocated numeric;
  source_id text;
BEGIN
  IF TG_TABLE_NAME = 'Payment' THEN source_id := NEW.id;
  ELSE source_id := NEW."paymentId"; END IF;
  SELECT * INTO source FROM "Payment" WHERE id = source_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF source.direction = 'OUTBOUND' THEN
    IF TG_TABLE_NAME <> 'Payment' OR source.status <> 'COMPLETED' OR NOT EXISTS (
      SELECT FROM "RefundDisbursement" d JOIN "Refund" r ON r.id = d."refundId"
      WHERE d."paymentId" = source.id AND r.amount = source.amount AND r.status = 'PROCESSED'
        AND r."residentId" = source."residentId" AND r.mode = source.mode
    ) THEN RAISE EXCEPTION 'Invalid disbursement' USING ERRCODE = '23514'; END IF;
    RETURN NULL;
  END IF;
  SELECT COALESCE(sum(amount),0) INTO allocated FROM "PaymentAllocation" WHERE "paymentId" = source_id;
  SELECT COALESCE(sum(amount),0) INTO refunded FROM "Refund" WHERE "paymentId" = source_id AND status = 'PROCESSED';
  IF source.status = 'COMPLETED' AND source.amount <> allocated + refunded + source."unallocatedAmount" THEN
    RAISE EXCEPTION 'Unbalanced receipt' USING ERRCODE = '23514';
  END IF;
  IF source.status = 'REVERSED' AND (refunded > 0 OR source."reversedById" IS NULL OR source."reversedAt" IS NULL
    OR coalesce(length(trim(source."reversalReason")),0) < 5 OR source."unallocatedAmount" <> 0) THEN
    RAISE EXCEPTION 'Invalid reversal' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER receipt_totals AFTER INSERT OR UPDATE ON "Payment"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconcile_receipt();
CREATE CONSTRAINT TRIGGER allocation_totals AFTER INSERT ON "PaymentAllocation"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconcile_receipt();
CREATE CONSTRAINT TRIGGER refund_totals AFTER INSERT OR UPDATE ON "Refund"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconcile_receipt();
