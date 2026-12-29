-- Isolated database. No accounts or posting policies are provisioned by migrations.
CREATE TABLE hms_account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL REFERENCES "Organization"(id),
  code text NOT NULL CHECK (btrim(code) <> ''),
  label text NOT NULL CHECK (btrim(label) <> ''),
  kind text NOT NULL CHECK (kind IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
  active boolean NOT NULL DEFAULT true,
  UNIQUE (organization_id, code),
  UNIQUE (organization_id, id)
);

-- Scope limited to one untaxed charge category on a single invoice.
CREATE TABLE hms_invoice_posting_rule (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL REFERENCES "Organization"(id),
  hostel_id text NOT NULL REFERENCES "Hostel"(id),
  category "ChargeType" NOT NULL CHECK (category NOT IN ('DEPOSIT','DISCOUNT')),
  debit_account uuid NOT NULL,
  credit_account uuid NOT NULL,
  approved_by text NOT NULL REFERENCES "User"(id),
  approval_reference text NOT NULL CHECK (btrim(approval_reference) <> ''),
  effective_from date NOT NULL,
  active boolean NOT NULL DEFAULT false,
  FOREIGN KEY (organization_id, debit_account) REFERENCES hms_account(organization_id, id),
  FOREIGN KEY (organization_id, credit_account) REFERENCES hms_account(organization_id, id),
  UNIQUE (hostel_id, category, effective_from),
  CHECK (debit_account <> credit_account)
);

CREATE TABLE hms_journal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id text NOT NULL REFERENCES "Organization"(id),
  hostel_id text NOT NULL REFERENCES "Hostel"(id),
  source_type text NOT NULL CHECK (source_type = 'INVOICE_ISSUE'),
  invoice_id text NOT NULL REFERENCES "Invoice"(id),
  business_date date NOT NULL,
  currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  actor_id text NOT NULL REFERENCES "User"(id),
  rule_id uuid NOT NULL REFERENCES hms_invoice_posting_rule(id),
  request_key uuid NOT NULL,
  posted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (organization_id, source_type, invoice_id),
  UNIQUE (organization_id, source_type, request_key)
);
CREATE INDEX hms_journal_period ON hms_journal(hostel_id, business_date);
CREATE TABLE hms_journal_line (
  journal_id uuid NOT NULL REFERENCES hms_journal(id),
  account_id uuid NOT NULL REFERENCES hms_account(id),
  debit numeric(14,2) NOT NULL DEFAULT 0,
  credit numeric(14,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (journal_id, account_id),
  CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);
CREATE TRIGGER journal_immutable BEFORE UPDATE OR DELETE ON hms_journal
FOR EACH ROW EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER journal_line_immutable BEFORE UPDATE OR DELETE ON hms_journal_line
FOR EACH ROW EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER rule_identity_immutable BEFORE UPDATE OF organization_id, hostel_id, category,
 debit_account, credit_account, approved_by, approval_reference, effective_from ON hms_invoice_posting_rule
FOR EACH ROW EXECUTE FUNCTION finance_immutable();
CREATE TRIGGER account_identity_immutable BEFORE UPDATE OF organization_id, kind, code ON hms_account
FOR EACH ROW EXECUTE FUNCTION finance_immutable();

-- Check the final state after the header and both lines have been inserted.
CREATE FUNCTION hms_check_journal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  target uuid;
  expected numeric;
  debits numeric;
  credits numeric;
  debit_id uuid;
  credit_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'hms_journal' THEN target := NEW.id; ELSE target := NEW.journal_id; END IF;
  SELECT i."grandTotal", r.debit_account, r.credit_account INTO expected, debit_id, credit_id
  FROM hms_journal j
  JOIN "Organization" o ON o.id = j.organization_id AND o.currency = j.currency
  JOIN "Hostel" h ON h.id = j.hostel_id AND h."organizationId" = o.id
  JOIN "User" u ON u.id = j.actor_id AND u."organizationId" = o.id AND u.status = 'ACTIVE'
  JOIN "Invoice" i ON i.id = j.invoice_id AND i."issueDate" = j.business_date
  JOIN "Stay" s ON s.id = i."stayId" AND s."hostelId" = h.id AND s."residentId" = i."residentId"
  JOIN hms_invoice_posting_rule r ON r.id = j.rule_id AND r.hostel_id = h.id AND r.organization_id = o.id
  JOIN "User" approver ON approver.id = r.approved_by AND approver."organizationId" = o.id
  JOIN hms_account d ON d.id = r.debit_account AND d.active AND d.kind = 'ASSET'
  JOIN hms_account c ON c.id = r.credit_account AND c.active AND c.kind = 'INCOME'
  WHERE j.id = target AND i.status IN ('ISSUED','PARTIALLY_PAID','OVERDUE','PAID')
    AND i."creditsInvoiceId" IS NULL AND i."creditedAmount" = 0 AND i."taxTotal" = 0
    AND i."discountTotal" = 0 AND r.active AND r.effective_from <= j.business_date
    AND i."grandTotal" = (SELECT sum("lineTotal") FROM "InvoiceItem" WHERE "invoiceId" = i.id)
    AND NOT EXISTS (SELECT FROM "InvoiceItem" WHERE "invoiceId" = i.id AND "chargeType" <> r.category)
    FOR SHARE OF r, d, c, i;
  IF expected IS NULL OR expected <= 0 THEN
    RAISE EXCEPTION 'Journal source or approved rule unavailable' USING ERRCODE = '23514';
  END IF;
  SELECT sum(debit), sum(credit) INTO debits, credits FROM hms_journal_line WHERE journal_id = target;
  IF debits IS DISTINCT FROM expected OR credits IS DISTINCT FROM expected OR EXISTS (
    SELECT FROM hms_journal_line WHERE journal_id = target AND
      ((debit > 0 AND account_id <> debit_id) OR (credit > 0 AND account_id <> credit_id))
  ) THEN RAISE EXCEPTION 'Journal does not reconcile to the approved source' USING ERRCODE = '23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journal_totals AFTER INSERT ON hms_journal
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION hms_check_journal();
CREATE CONSTRAINT TRIGGER journal_line_totals AFTER INSERT ON hms_journal_line
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION hms_check_journal();

-- Until reversal journals are enabled, disallow adjustments to posted sources.
CREATE FUNCTION hms_protect_journal_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT FROM hms_journal WHERE invoice_id = OLD.id) THEN
    RAISE EXCEPTION 'Reversal journal required before correction' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER journal_source_guard BEFORE UPDATE ON "Invoice"
FOR EACH ROW WHEN (NEW.status IN ('CANCELLED','VOID') OR NEW."creditedAmount" <> OLD."creditedAmount")
EXECUTE FUNCTION hms_protect_journal_source();
