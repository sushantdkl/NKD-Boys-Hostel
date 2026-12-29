# Verification strategy

Use npm run check and npm run test:db. The database runner only accepts a local maintenance connection. It creates a random database, initializes the schema and seed, clones the template per suite and drops its own test databases. Never run fixtures on an operating property. Require failure, replay, denial, rollback and concurrent cases for critical writes. Exercise the seven workflows in SRS section 20 with independent control totals and role-scoped accounts before UAT. Record evidence separately for each gate.
