# Reconciliation and migration gate

Run `npm run test:db` to exercise `verify-billing.mts` and `verify-finance.mts` in disposable databases. The latter independently checks the following NPR amounts.

* One invoice of 100, two concurrent submissions of one 70 receipt, then a 10 credit leave 20 outstanding. Only one of two competing 20 allocations may succeed.
* A 50 advance supports one of two competing 40 claims. After independent payout the credit is 10. A second decision cannot create a second outbound document.
* Reversing the original 70 receipt preserves its allocation evidence and restores exactly 70 outstanding. The 10 credit remains effective.

For active invoices, balance equals original total less completed allocations and credits. For completed inbound receipts, original amount equals allocations plus processed refunds plus remaining credit. These checks do not prove GL, cash, AP, deposit or trial balance reconciliation.

Before applying 030, back up and restore a copy, compare document counts, receipt totals and open balances. The migration replaces the balance constraint transactionally and refuses databases with historic credit notes or approved or processed refunds. Those need reviewed mapping, backup, a separate migration and finance approval. Never delete history to pass this gate. Rehearse recovery on a separate database and compare the same controls before switching over.

The separate `verify-journal.mts` fixture exercises missing configuration, permission denial, rollback of an unbalanced entry, concurrent retries, duplicate source, attempted deletion, as-of filtering and one audit entry. It passed on the disposable test database with NPR 100.01 receivable debit and NPR 100.01 income credit, net zero. The mapping exists only inside this synthetic test.
