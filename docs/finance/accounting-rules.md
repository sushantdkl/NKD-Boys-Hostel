# Finance approval boundary

The legacy ledger lists cash receipts and expenses. It does not establish a general ledger or trial balance. Production posting requires approved account mappings, effective dates, fiscal locks and sign-off on opening balances. Never infer deposit revenue from the legacy deposit invoice line. Reconcile deposit liabilities separately before migration. No statutory rates, provider connections or accounting approvals are inferred.

## Internal journal controls

Migration 040 adds an unconfigured account catalogue, effective invoice mapping rules, immutable journal headers and immutable debit or credit lines. No business accounts, production approval references, roles or posting mappings are seeded. An internal caller must provide an authorized scoped session and an active rule referencing an approved asset and income account. The posting function accepts a source invoice ID and request UUID. It derives amounts, currency, scope and business date from database records.

At transaction commit, PostgreSQL checks both sides independently against the original invoice, validates the matching account pair and rejects unbalanced, empty or duplicate postings. A scoped as-of query returns debit, credit and net balances by account. The current source is limited to a single-category, untaxed, undiscounted invoice linked to a stay. Posted sources cannot be voided or credited until reversal journals are supported.

The engine is internal only. No customer posting workflow is active. Finance must approve configuration and mappings, reversal and period controls, charge and receipt integrations, authorization policy, import totals and reports before use.
