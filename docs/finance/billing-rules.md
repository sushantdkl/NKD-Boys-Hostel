# Billing and collection

FR-BIL-003 through FR-BIL-007, FR-PAY-001/002/006/008/010, FR-IAM-004 and FR-TXN-001/002/003 have partial controls in the billing services. Collection, reversal, refund request and decision actions require an authorized session and a UUID idempotency key. Preserve that key on uncertain retries. The database stores a fingerprint, actor and canonical result within each organization and command, in the same transaction as the audit event. Reuse with another actor or payload fails. Closing the dialog discards the local key, so check history before starting a fresh command.

Invoice quantities and percentage rates use scaled integers rounded to the nearest paisa, ties away from zero. Invoice issuance locks the draft. A recurring run locks each stay and rechecks for an existing invoice before issue. Versioned tariff plans, component-specific keys, approved tax rules, scheduled jobs and period locks remain outstanding.

Under Billing → Payments, the cashier reviews the collection and supplies a reference for noncash receipts. Explicit allocations must fit open balances. Automatic collection applies by due date, issue date and identifier. Excess remains unapplied. Refund credit requests reserve unused advance against an original receipt. A different authorized operator records verified payout or rejection. Noncash payouts require a reference. This workflow records manual evidence only. It has no gateway integration. Reversal requires an independent operator and preserves allocations. It is unavailable while a refund is pending or processed.

Applied fees, deposit releases, partial reversals, split tender, adjustment approvals and checkout deductions need additional workflows. A payment advance is separate from a security deposit.
