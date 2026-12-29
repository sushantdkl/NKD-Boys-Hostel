# PostgreSQL architecture

## Storage and ownership

Each deployment binds one PostgreSQL database to one property. See [tenant isolation](tenant-isolation.md). Legacy records frequently rely on indirect ownership. A payment references a resident, an assignment references a stay and bed, and a bed belongs to a room at a hostel. A database role with unrestricted access to these tables cannot safely serve unrelated customers. Separate schema ownership, application privileges, migration authority and restore credentials in deployment.

| Source | Main relationships | Integrity rule to preserve |
| --- | --- | --- |
| Organization, Hostel, Floor, RoomType, Room, Bed | A hostel owns floors, categories and rooms. Rooms own labeled beds. | Scope codes to parents. Archive referenced capacity. Prevent disabled structure from accepting new stays. |
| User, Role, RolePermission, Permission, Session | One role per current staff account. Tokens reference that account. | Match the active organization on user and role. Keep actor history after revocation. |
| Inquiry, InquiryEvent, Resident, Guardian, ResidentDocument | A prospective inquiry records changes and the resulting resident link. Guardians and documents are separately scoped. | A unique command reference and version protect transitions. Check authorization before returning notes. |
| Stay, BedAssignment, AttendanceEvent, LeaveRequest | Identity survives checkout. Assignment history belongs to a stay. Movement observations and planned absence are distinct. | Serialize transfers. Use inclusive starts and exclusive ends. Exclude cancelled assignments. Corrections append observations. |
| Invoice, InvoiceItem, Payment, PaymentAllocation, Refund | Invoice lines define issued value. Allocations link receipts to invoices. Refunds reference original payments. | Preserve issued terms, track credits separately, validate disbursement and forbid over-allocation. |
| Vendor, Expense, PurchaseOrder, PurchaseOrderItem, StockItem, StockMovement | Receiving an order changes inventory through an explicit movement. | Serialize competing issues and receipts. The item balance must reconcile to movements. |
| Staff, StaffShift, StaffAttendance, StaffLeave, Payroll | Employment is distinct from login. Payroll identity includes employee and period. | Preserve prior earnings and restrict disclosure even after offboarding. |
| AuditLog, Setting, NumberSequence | Organization-linked evidence, configuration and business numbering. | Restrict audit reads, retain changes and allocate a number within the source transaction. |

## Evolution

[Baseline](../../database/schema.sql) creates a new installation. An existing baseline requires the upgrade path. [Migration runner](../../database/migrate.mjs) takes a transaction-scoped advisory lock, checks ordered file names and SHA-256 fingerprints in `hms_schema_version` and applies new numbered SQL. An unknown, reordered or changed applied file must halt deployment. Use a later corrective file and a reviewed recovery plan.

| Change | Scope | Review before applying |
| --- | --- | --- |
| [010 platform](../../database/migrations/010-platform.sql) | Deployment cardinality, rate-limit buckets, password-reset index, visitor integrity, stock protection, settings history | Refuse multiple organizations or hostels. Reconcile repeated open visitor contacts and invalid time order. Setting change capture starts with migration, with no invented prior history. |
| [020 residential](../../database/migrations/020-residential.sql) | Assignment order and GiST interval exclusions by bed and stay, inquiry queue and transition history | Verify extension support, cancelled intervals, releases and overlapping legacy assignments. A date-only start has midnight precision. Validate transfer and checkout semantics before relying on intraday histories. |
| [030 finance](../../database/migrations/030-finance.sql) | Credits, immutable issued values, receipt checks, command results, refund source and checker constraints | Review historic credits and refunds, allocation controls and transaction ordering. Existing credit notes and processed or approved refunds require explicit finance reconciliation. Deferred checks run at commit. |
| [040 ledger](../../database/migrations/040-ledger.sql) | Account definitions, approval-backed mapping, unique invoice issue headers, immutable one-sided lines and deferred exact-balance checks | Internal scope covers one eligible charge category on a positive, undiscounted, untaxed invoice with a linked stay. No chart or approval is seeded. Require a controlled reversal process before correcting posted sources. |
| [050 attendance](../../database/migrations/050-attendance.sql) | Inclusive leave overlap exclusion, one correction per target, protected bulk attendance commands and unique stay marks | Reconcile overlapping open leave and repeated corrections. Unlike assignments, both legacy leave boundary dates count. An event timestamp cannot stand in for a fully configured hostel session. |
| [060 access](../../database/migrations/060-access.sql) | Retires old migration bookkeeping, adds account access windows and setting approval references | Stops on unrecognised legacy history. |
| [070 resident identity](../../database/migrations/070-resident-identity.sql) | Normalized identity references and append-only duplicate decisions | Backfills references from identity documents. Existing duplicates are kept for staff review. |

Review [migration and cutover](../operations/migration-plan.md). Never modify live history to make a constraint pass. Retain source IDs, certify exact control totals and rehearse restoring a consistent file set with its database.

## Repository contract

`src/server/db/index.js` owns pooling, transactions and repository operations. `tables.js` defines the mapped fields and relation edges. `query.js` validates identifiers, binds values and decodes numeric and date data. New fields used through the mapped repository require matching metadata. Direct parameterized SQL can own narrower commands such as row locks and version checks. Pass the same transaction client through the entire command. Check the final commit before indicating success.

Use fixed-point values for money. Preserve units and quantity scale separately. The existing financial records alone cannot establish double-entry journals, deposit liabilities or AP balances. See [finance controls](../finance/accounting-rules.md).
