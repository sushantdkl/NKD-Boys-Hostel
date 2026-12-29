# Migration and cutover

Inventory versions, database role grants, private storage and customer ownership. Freeze writes and take a verified backup before change. Restore into an isolated rehearsal environment, compare row counts, duplicate references, invalid stay intervals, orphan links and control totals. Apply versioned SQL in order. Reject scope ambiguity or checksums that differ. Review failures before retry. Roll back by restoring into a separate database and switching the endpoint after reconciliation. Never rewind a live ledger.

Legacy import order follows SRS section 26. Map masters and staff first, then residents and contacts, stays, assignments, AR, deposits, AP, GL, stock, approved history and private files. Quarantine invalid rows with source IDs. Require operator and accountant sign-off. The schema migration runner does not import legacy business records.
