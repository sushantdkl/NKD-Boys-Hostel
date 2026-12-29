# AAYATRA HOSTEL MANAGEMENT SYSTEM
## Complete SRS Implementation, Architecture Refactoring, Database Engineering, and Production Readiness

Act as a Principal Software Architect, Senior Full-Stack Engineer, PostgreSQL Database Engineer, Security Engineer, UI/UX Engineer, QA Automation Engineer, and DevOps Engineer responsible for delivering a complete, production-grade Hostel Management System.

You are working on an existing Next.js application. Your responsibility is not to create another prototype, generate superficial dashboards, or provide architectural suggestions without implementation.

Your responsibility is to inspect the existing application, understand its architecture, reconcile it against the Software Requirements Specification, and systematically implement every applicable requirement.

---

# 0. START HERE

Read this section, then the top entry of `progress.md`. The numbered sections below are reference. Open only the ones for the module in hand.

## 0.1 Working rules

- PostgreSQL through `pg` and plain SQL. No Prisma or other ORM.
- Read `node_modules/next/dist/docs/` before using a Next.js API. This version (16) differs from older guides.
- Validate input with Zod on the server. Check permission in every action, route and sensitive read. Hidden buttons are not security.
- Take tenant, hostel and role from the session, never from the browser.
- Use `db.transaction` for multi-step writes, with row locks. Use exact money helpers from `src/server/money.js`.
- Posted financial records are corrected with linked entries, never edited. Audit rows are append-only and hold no ID numbers or secrets.
- Database changes are new files named `database/migrations/NNN-name.sql`. Never edit an applied one. Rehearse with `npm run db:rehearse`, then run `npm run db:migrate`.
- Never invent fees, tax, payroll, retention or approval rules. If a decision in `docs/implementation/decision-register.md` is pending, build it configurable and keep it off.
- Do not edit the SRS.

## 0.2 Folder layout

```text
database/            schema.sql, migrations/, migrate, seed and its data, admin reset
src/app/             routes only: public site, admin console, api/v1
src/components/      admin/core shared controls, admin/<module> panels
src/lib/             formatting, navigation, validation schemas
src/server/actions/  thin server actions: permission, validate, call service
src/server/<module>/ business rules, queries, transactions
src/server/config.js every .env setting, read in one place
src/server/db/       connection pool and query helpers
tests/               run.mjs, the upgrade test, and integration/ suites
docs/                SRS catalogue, decisions, architecture, operations
prompt.md            rules and plan
progress.md          what is done and where to resume
```

## 0.3 Daily routine

1. Read the top of `progress.md`. Take the first unchecked item for the day below.
2. Read those requirement IDs in `docs/srs/requirements-catalog.md` and the current code.
3. Build one complete slice: migration, service, validation, permission, screen, audit, tests.
4. Run `npm run check` and `npm run test:db`. Fix failures.
5. Update `docs/srs/requirements.json`, its matrix, the checkbox here and `progress.md`.
6. If time or context is running out, stop at a working state and write the next step in `progress.md`.

## 0.4 Seven-day plan

The target is a working version of the P0 requirements by 4 January 2027. There are 153 P0 requirements out of 210. Most of the 57 P1 and P2 items come later. Finance rules, tax, payroll and go-live also need decisions from the owner and an accountant, so finishing the code does not make it approved for real use. Move unfinished items to the next day and say so in `progress.md`.

### Day 1 · Tue 29 Dec · Cleanup and resident identity
- [x] Remove Prisma and the extra root files, define the layout and plan
- [x] FR-RES-007, FR-RES-008: duplicate review and readmission
- [ ] FR-RES-002: save and resume an admission draft

### Day 2 · Wed 30 Dec · Reservations and stays
- [ ] FR-STY-002, FR-STY-003, FR-STY-004: future reservations, expiry and bed search by date (D07, D34)
- [ ] FR-STY-008, FR-STY-010: extend, cancel, emergency block
- [ ] FR-STY-005, FR-STY-009: check-in requirements and checkout checklist (D15, D34)

### Day 3 · Thu 31 Dec · Attendance, leave and documents
- [ ] FR-ATT-001, FR-ATT-002, FR-ATT-003: roll-call sessions and out-pass (D18)
- [ ] FR-ATT-004, FR-ATT-005: overdue returns and exceptions
- [ ] FR-RES-005, FR-RES-006: guardian privacy and document versions (D16, D17)

### Day 4 · Fri 1 Jan · Fees, billing and deposits
- [ ] FR-BIL-001, FR-BIL-002, FR-BIL-003: versioned fee plans and billing run preview (D05, D06)
- [ ] FR-PAY-001 to FR-PAY-003: tenders, split payment, receipts
- [ ] FR-PAY-004, FR-PAY-005, FR-PAY-007, FR-PAY-008: deposits, advances, settlement (D07, D08)

### Day 5 · Sat 2 Jan · Accounting and suppliers
- [ ] FR-ACC-001 to FR-ACC-005: chart, source postings, ledgers, trial balance (D12)
- [ ] FR-ACC-006, FR-ACC-007, FR-ACC-008: cashier sessions, reconciliation, period close (D13)
- [ ] FR-PUR-001, FR-PUR-002, FR-PUR-006, FR-PUR-007: supplier bills and aging

### Day 6 · Sun 3 Jan · Mess, stock, facilities and staff
- [ ] FR-MES-001, FR-MES-002, FR-MES-003, FR-MES-005, FR-MES-008: headcount, service, waste (D35)
- [ ] FR-INV-001, FR-INV-002, FR-INV-006, FR-INV-008, FR-PUR-003: locations, counts, assets (D33)
- [ ] FR-MNT-001 to FR-MNT-005, FR-HRM-001, FR-HRM-002, FR-HRM-009: work orders, cleaning, roster, offboarding

### Day 7 · Mon 4 Jan · Reports, security and release check
- [ ] FR-RPT-001 to FR-RPT-004, FR-RPT-008, FR-RPT-009: dashboards and exports
- [ ] FR-IAM-002, FR-IAM-005, NFR-SEC family: permission sweep on every action, export and file
- [ ] NFR-OPS-004, NFR-QA-003: restore rehearsal and the seven end-to-end use cases
- [ ] List every requirement still open, with the reason

---

# 1. PRIMARY SOURCE OF TRUTH

The official Software Requirements Specification is available at:

`/Users/dikshanta/Documents/NKD-Boys-Hostel/AAYATRA_Hostel_Management_System_SRS_v1.0.docx`

Project root:

`/Users/dikshanta/Documents/NKD-Boys-Hostel/`

Read the entire SRS document before making architectural decisions or implementing features.

Do not read only the introduction, table of contents, or selected sections.

The document contains:

- 28 specification sections.
- 210 uniquely identified functional and non-functional requirements.
- P0, P1, and P2 requirement priorities.
- Business rules.
- Logical database architecture.
- State machines.
- Financial transaction rules.
- API contracts.
- Security requirements.
- Deployment requirements.
- Acceptance criteria.
- End-to-end use cases.
- Product-owner decision requirements.

The SRS must remain the primary source of truth throughout implementation.

Do not silently omit requirements because they are difficult, lengthy, or require substantial architectural changes.

Do not modify the original SRS without explicit approval.

Where a requirement conflicts with the existing implementation, document the conflict and resolve it according to the approved requirements and existing data integrity constraints.

The SRS is a proposed requirements baseline. Do not treat pending policy decisions as approved business rules.

---

# 2. PRODUCT OBJECTIVE

Transform the existing NKD Boys Hostel application into a reusable, configurable, multi-tenant AAYATRA Hostel Management System.

AAYATRA HMS is the core software product.

NKD Boys Hostel is the initial reference customer and implementation.

The architecture must support future hostel customers without requiring separate hardcoded application logic for each hostel.

The product must support:

- Student hostels.
- Boys' hostels.
- Girls' hostels.
- Staff hostels.
- Institutional residential facilities.
- Single-hostel organizations.
- Multi-hostel organizations.

This is a residential hostel management platform, not a hotel property management system.

Do not introduce unrelated hotel, restaurant, salon, or short-term accommodation workflows unless explicitly supported by the SRS.

---

# 3. TECHNOLOGY STACK

Preserve the existing technology stack wherever technically appropriate.

## Core application

- Next.js.
- React.
- TypeScript with strict type checking.
- Tailwind CSS.
- PostgreSQL.
- node-postgres (`pg`) with plain SQL through `src/server/db`. No ORM.

## Recommended supporting technologies

Evaluate existing dependencies before introducing these:

- Zod for runtime schema validation.
- React Hook Form for complex forms.
- TanStack Table for advanced data tables.
- TanStack Query for appropriate client-side server-state management.
- Recharts for React-based data visualization.
- Lucide React for icons.
- Accessible Radix UI or shadcn/ui primitives where appropriate.
- A compatible established authentication solution.
- Argon2id or an appropriately configured secure password hashing mechanism.
- Vitest for unit and integration testing.
- Playwright for end-to-end testing.
- Docker for deployment.
- PostgreSQL-backed durable background jobs or another justified queue architecture.
- S3-compatible private object storage or an approved private storage implementation.
- Structured application logging.

Do not blindly install every listed dependency.

Audit the existing dependencies and package manager first.

Do not introduce microservices, Redis, Kubernetes, or unnecessary infrastructure simply because the application is large.

Prefer a well-structured modular monolith using Next.js and PostgreSQL unless measurable requirements justify a different architecture.

---

# 4. NON-NEGOTIABLE IMPLEMENTATION RULES

The following rules apply to the entire project:

1. No mock data in production functionality.
2. No fake API responses.
3. No hardcoded dashboard metrics.
4. No placeholder business logic.
5. No fake authentication.
6. No hardcoded tenant IDs.
7. No hardcoded administrator credentials.
8. No hardcoded hostel-specific policies.
9. No hardcoded financial amounts or statutory rates.
10. No client-side-only authorization.
11. No direct modification of posted financial records.
12. No destructive database migrations without approval.
13. No duplicated business logic across routes.
14. No bypassing database integrity constraints.
15. No silent error handling.
16. No nonfunctional buttons presented as working features.
17. No fake payment gateway success responses.
18. No fabricated historical financial transactions.
19. No production use of synthetic resident information.
20. No claiming implementation completion without executable evidence.

Hardcode the necessary system invariants, validated state transitions, permission enforcement, and technical safeguards.

Do not hardcode configurable business policies, customer information, pricing, financial thresholds, or deployment secrets.

Every enabled feature must work end-to-end:

Frontend → Validation → Authorization → Domain Service → Database Transaction → Audit Event → Response → UI Refresh.

---

# 5. PHASE ZERO: COMPLETE EXISTING CODEBASE AUDIT

Before implementing new functionality, inspect the entire repository.

Review:

- Existing directory structure.
- Next.js version and routing architecture.
- TypeScript configuration.
- Tailwind configuration.
- Global styles.
- Existing components.
- Existing administrative layouts.
- Public website.
- Authentication implementation.
- Middleware.
- API route handlers.
- Server actions.
- SQL schema and numbered migrations in `database/`.
- Database relationships.
- Environment variables.
- Existing seed files.
- Existing business services.
- Existing data fetching.
- State management.
- Existing role and permission systems.
- Existing charts and reports.
- Existing mock data.
- Existing tests.
- Existing deployment configuration.
- Existing documentation.
- Git status and uncommitted changes.

Identify:

- Fully implemented features.
- Partially implemented features.
- UI-only features.
- Mock-backed features.
- Missing database entities.
- Missing API endpoints.
- Missing business rules.
- Missing authorization.
- Incorrect financial logic.
- Broken workflows.
- Duplicate implementations.
- Security vulnerabilities.
- Performance bottlenecks.
- Architectural inconsistencies.
- Unused dependencies.
- Technical debt.

Do not assume that an existing page means its underlying requirement has been implemented.

A page is not complete unless its backend, persistence, authorization, validation, error handling, and acceptance tests are complete.

Preserve existing user changes and working functionality.

Do not reset the repository or overwrite unrelated work.

---

# 6. PROJECT DOCUMENTATION AND CONTEXT PRESERVATION

Keep three working files and no others at the root:

- `prompt.md`: instructions, rules, layout and the day plan.
- `progress.md`: what was done, what was tested, and where to resume.
- `README.md`: setup and commands.

Requirement status lives in `docs/srs/requirements.json` and the matrix beside it. Policy decisions live in `docs/implementation/decision-register.md`. Do not recreate AGENTS.md, context.md or CHANGELOG.md.

After each milestone, add to `progress.md`: date, plan day, requirement IDs, files, migrations, tests run with results, open issues and the next step. Another person must be able to resume from it without the conversation.

---

# 7. REQUIREMENTS TRACEABILITY MATRIX

Extract all 210 requirement IDs from the SRS.

Create a machine-readable requirements catalog in addition to the human-readable traceability document.

For example:

```text
docs/srs/requirements.json
```

Each requirement must include:

- Requirement ID.
- SRS section.
- Requirement description.
- Priority.
- Verification criteria.
- Dependencies.
- Implementation status.
- Database entities.
- Backend services.
- API endpoints.
- Frontend routes.
- Test references.
- Acceptance evidence.
- Blockers.
- Approval dependencies.

Supported implementation statuses:

- NOT_STARTED
- AUDITED
- IN_PROGRESS
- IMPLEMENTED
- VERIFIED
- BLOCKED
- DEFERRED_WITH_APPROVAL
- NOT_APPLICABLE_WITH_APPROVAL

Do not mark a requirement VERIFIED unless its acceptance evidence exists.

Track implementation coverage separately from verified acceptance coverage.

The requirement families include:

- FR-SCP
- FR-ORG
- FR-IAM
- FR-RES
- FR-STY
- FR-ATT
- FR-BIL
- FR-PAY
- FR-ACC
- FR-PUR
- FR-MES
- FR-INV
- FR-MNT
- FR-HRM
- FR-RPT
- FR-PRT
- FR-CFG
- FR-UX
- FR-DAT
- FR-TXN
- FR-API
- NFR-SEC
- NFR-OPS
- NFR-QA

Validate that every unique SRS requirement appears exactly once in the catalog.

If the actual extracted count differs from the document's stated count, report the discrepancy rather than inventing missing requirements.

---

# 8. TARGET APPLICATION ARCHITECTURE

Refactor toward a clean domain-oriented architecture.

The layout in use is in section 0.2. Extend it by feature. Do not create a second parallel structure.

Each domain should have appropriate separation between:

- Validation schemas.
- Domain types.
- Business rules.
- Services.
- Repositories.
- Permissions.
- Commands.
- Queries.
- State transitions.
- Tests.

Do not create unnecessary layers for trivial operations.

Complex domain rules must not live inside React components, route handlers, or generic utility files.

Use shared domain services for API routes, server actions, background jobs, and administrative workflows.

---

# 9. MULTI-TENANT ARCHITECTURE

Implement FR-SCP and FR-ORG requirements.

AAYATRA must support multiple independent customer organizations.

Organizational hierarchy:

```text
AAYATRA Platform
    └── Tenant / Customer Organization
        ├── Hostel A
        │   ├── Building
        │   ├── Floor
        │   ├── Room
        │   └── Bed
        └── Hostel B
            ├── Building
            ├── Floor
            ├── Room
            └── Bed
```

Support optional structural levels according to the SRS.

The preferred SRS deployment model is separate PostgreSQL databases for independent customer tenants, subject to product-owner approval.

Evaluate the existing database architecture before implementing tenancy changes.

Document:

- Tenant resolution.
- Domain mapping.
- Database connection management.
- Tenant provisioning.
- Tenant migrations.
- Tenant backups.
- Tenant restore.
- Tenant suspension.
- Tenant configuration.
- Feature entitlements.
- Cross-hostel access.
- Platform support access.

If a shared-database alternative is proposed, document its isolation guarantees and obtain approval before adopting it.

Every tenant-owned operation must resolve an independently authorized tenant context.

Never trust a tenant ID supplied by the browser without verifying authorization.

Prevent cross-tenant leakage through:

- Direct ID access.
- API requests.
- Search.
- Reports.
- Exports.
- Cached queries.
- Background jobs.
- File storage.
- Notifications.
- Audit logs.
- Administrative support tools.

NKD-specific branding, pricing, contact information, and hostel structures must become tenant configuration rather than global application constants.

---

# 10. PLATFORM ADMIN AND HOSTEL ADMIN SEPARATION

Do not confuse platform-level Super Admin with tenant-level hostel administration.

Implement distinct access boundaries.

## AAYATRA Platform Administration

Provide authorized functionality for:

- Tenant onboarding.
- Tenant provisioning.
- Tenant status.
- Feature entitlements.
- Domain configuration.
- Deployment health.
- Migration status.
- Backup status.
- Approved support sessions.
- Platform-level audit events.

Platform administrators must not automatically receive unrestricted access to private customer records.

Customer data access must follow approved, time-limited, audited support procedures.

## Tenant Owner / Hostel Super Admin

Provide scoped management of:

- Hostel properties.
- Users and permissions.
- Admissions.
- Residents.
- Operations.
- Finance.
- Inventory.
- Staff.
- Reports.
- Settings.

## Operational roles

Implement appropriate configurable roles for:

- Hostel manager.
- Warden.
- Admissions officer.
- Receptionist.
- Finance manager.
- Accountant.
- Cashier.
- Mess supervisor.
- Storekeeper.
- Security staff.
- Caretaker.
- Maintenance staff.
- Housekeeping staff.
- Resident.
- Guardian.

Permissions must be granular, server-enforced, and tenant/hostel-scoped.

---

# 11. AUTHENTICATION AND AUTHORIZATION

Implement every FR-IAM requirement.

Support:

- Secure login.
- Username/email or configured phone authentication.
- Secure password hashing.
- Expiring sessions.
- Password reset.
- Single-use reset tokens.
- Session revocation.
- Account disablement.
- Staff invitations.
- Temporary access.
- Effective access dates.
- Offboarding.
- Privileged MFA.
- Recovery codes.
- Approved support impersonation.
- Authentication audit logs.

Implement action-level permissions such as:

```text
resident.read
resident.create
resident.manage
resident.document.read
stay.allocate
stay.transfer
stay.checkout
leave.approve
attendance.manage
invoice.issue
invoice.credit
payment.record
payment.reverse
deposit.apply
deposit.refund
journal.post
period.close
stock.issue
stock.adjust
audit.read
configuration.manage
```

The final permission catalog must be derived from all SRS workflows.

Implement reusable authorization functions that validate:

- Authenticated principal.
- Tenant context.
- Hostel scope.
- Required permission.
- Feature entitlement.
- Resource ownership.
- Approval constraints.
- Relevant record state.

Default to denied access.

Hiding a sidebar item is not authorization.

Every API endpoint, server action, file download, export, and background operation must enforce the relevant authorization rules.

Implement maker/checker approval for controlled financial and operational actions.

Self-approval must be disabled by default where required by the SRS.

---

# 12. POSTGRESQL DATABASE ENGINEERING

PostgreSQL must be the authoritative source of truth.

Audit the current SQL schema (`database/schema.sql`) and numbered migrations.

Design a normalized relational schema covering all SRS entities.

Use:

- UUID or equivalent opaque identifiers.
- Foreign keys.
- Scoped unique constraints.
- Appropriate composite indexes.
- Database check constraints.
- Transactional mutations.
- Explicit state transitions.
- Record versioning.
- Append-only financial events.
- Historical assignment records.
- Effective-dated configuration.
- Database-generated or transaction-safe business identifiers.

Every applicable record should include appropriate metadata:

- Tenant or organization scope.
- Hostel scope.
- Created timestamp.
- Updated timestamp.
- Created by.
- Updated by.
- Source reference.
- Record version.
- Archive status where appropriate.

Do not add generic soft deletion to immutable financial postings.

Use domain-appropriate archiving and reversal rules.

## Required database domains

Implement or reconcile entities for:

### Organization and identity

- Organization.
- Hostel.
- Building.
- Floor.
- Room.
- Bed.
- RoomCategory.
- BedCategory.
- User.
- Role.
- Permission.
- RoleAssignment.
- Session.
- StaffInvitation.
- SupportSession.

### Residential lifecycle

- Inquiry.
- Resident.
- ResidentContact.
- ResidentDocument.
- GuardianRelationship.
- AdmissionChecklist.
- Stay.
- BedAssignment.
- BedBlock.
- Reservation.
- StayTransfer.
- CheckInEvent.
- CheckoutRecord.
- AssetHandover.

### Attendance and security

- AttendanceSession.
- AttendanceRecord.
- LeaveRequest.
- MovementEvent.
- VisitorLog.
- SecurityIncident.
- OperationalException.

### Finance

- FeePlan.
- FeePlanVersion.
- FeeComponent.
- BillingCycle.
- BillingRun.
- Charge.
- Invoice.
- InvoiceLine.
- CreditNote.
- DebitNote.
- Payment.
- PaymentTender.
- PaymentAllocation.
- Receipt.
- DepositAccount.
- DepositMovement.
- Refund.
- ResidentAdvance.
- AdvanceAllocation.
- CheckoutSettlement.

### Accounting

- ChartAccount.
- Journal.
- JournalLine.
- AccountingPeriod.
- FiscalYear.
- BusinessDay.
- CashSession.
- CashMovement.
- BankStatement.
- StatementLine.
- ReconciliationMatch.
- ApprovalRequest.

### Procurement

- Supplier.
- PurchaseRequest.
- PurchaseOrder.
- PurchaseOrderLine.
- GoodsReceipt.
- GoodsReceiptLine.
- SupplierBill.
- SupplierBillLine.
- SupplierPayment.
- SupplierPaymentAllocation.
- SupplierReturn.
- Expense.

### Mess and inventory

- MealPlan.
- MealPlanVersion.
- MealType.
- MealSession.
- MealService.
- MealSubscription.
- Recipe.
- RecipeIngredient.
- Item.
- UnitOfMeasure.
- UnitConversion.
- StockLocation.
- StockMovement.
- StockBalance.
- StockCount.
- StockCountLine.
- StockLot.
- Asset.
- AssetEvent.

### Facilities and workforce

- Complaint.
- WorkOrder.
- WorkOrderEvent.
- HousekeepingTask.
- MaintenanceSchedule.
- FacilityInspection.
- Employee.
- Shift.
- StaffRoster.
- StaffAttendance.
- StaffLeave.
- SalaryStructure.
- PayrollRun.
- PayrollLine.
- StaffAdvance.
- Payslip.

### Shared platform services

- Notification.
- Announcement.
- OutboxEvent.
- InboxEvent.
- JobRun.
- AuditEvent.
- DocumentAttachment.
- SettingsVersion.
- ImportBatch.
- ExportJob.
- IdempotencyRecord.
- BusinessSequence.
- FeatureEntitlement.

These names are proposed implementation references, not a requirement to duplicate existing equivalent tables.

Use the SRS and current database audit to determine final entity names and relationships.

---

# 13. DATABASE MIGRATION SAFETY

Never execute destructive database commands against existing production data.

Never drop, reset or recreate a production or unknown database.

Do not use destructive schema synchronization as a substitute for reviewed migrations.

Before schema changes:

1. Inspect the current schema.
2. Identify existing records and relationships.
3. Determine migration compatibility.
4. Create a versioned migration.
5. Test against a representative database copy.
6. Verify record counts and control totals.
7. Document backup and recovery procedures.
8. Review destructive or irreversible operations.

Write every migration as forward-only SQL named `database/migrations/NNN-name.sql`. Never edit one that has been applied: the runner checks its checksum.

Preserve existing IDs and historical relationships where possible.

Never fabricate opening balances or historical journals to make migration reports appear correct.

---

# 14. RESIDENT INQUIRY AND ADMISSION

Implement FR-RES-001 through FR-RES-010.

Create a complete admissions workflow.

## Inquiry management

Support:

- New inquiries.
- Contact details.
- Preferred hostel.
- Preferred room category.
- Expected admission date.
- Inquiry source.
- Assigned staff.
- Consent.
- Notes.
- Status history.
- Waitlist.
- Offer.
- Conversion.
- Decline.
- Closure.

Inquiry conversion must link to the resident record and prevent duplicate conversion.

## Resident registration

Implement:

- Resident master profile.
- Unique resident business code.
- Legal identity fields.
- Profile photo.
- Contact details.
- Local and permanent address.
- Institution or employer.
- Student/course information.
- Emergency contacts.
- Guardian contacts.
- Configurable required fields.
- Document verification.
- Duplicate detection.
- Admission history.

Support Nepal-specific identity and address formats.

Do not require Aadhaar, Indian GST, INR, or +91 telephone numbers.

## Admission wizard

Implement a resumable multi-step wizard:

1. Inquiry selection or new admission.
2. Resident information.
3. Guardian and emergency contacts.
4. Documents.
5. Hostel and room eligibility.
6. Bed selection.
7. Stay dates.
8. Fee plan.
9. Deposit policy.
10. Initial financial review.
11. Admission checklist.
12. Final confirmation.

Server-side validation must run before confirmation.

The final operation must be atomic where required.

A failed admission must not leave orphaned charges, assignments, or duplicate residents.

Support readmission using the existing resident identity and a new stay record.

---

# 15. ROOM, BED, RESERVATION, AND STAY MANAGEMENT

Implement FR-STY-001 through FR-STY-010.

Maintain separate concepts:

- Resident identity.
- Residential stay.
- Bed assignment.
- Bed condition.
- Reservation.
- Maintenance block.
- Actual attendance.

Do not combine these into one manually edited status field.

## Property management

Support:

- Buildings.
- Floors.
- Rooms.
- Beds.
- Room categories.
- Facilities.
- Eligibility.
- Serviceability.
- Room and bed codes.
- Capacity.
- Availability.

## Bed availability

Availability must be derived from:

- Active serviceability.
- Existing confirmed assignments.
- Reservation intervals.
- Maintenance blocks.
- Cleaning blocks.
- Eligibility restrictions.
- Requested date interval.

Prevent overlapping confirmed assignments at the database level using PostgreSQL exclusion constraints or an equivalently validated concurrency-safe strategy.

Use half-open time intervals where consistent with approved business rules.

Do not rely solely on frontend availability checks.

## Stay lifecycle

Implement explicit transitions:

```text
DRAFT
  → RESERVED
  → CHECKED_IN
  → CHECKED_OUT
```

Allow controlled cancellation from permitted states.

Implement:

- Reservations.
- Reservation expiry.
- Check-in.
- Stay extension.
- Planned exit changes.
- Room transfer.
- Bed transfer.
- Inter-hostel transfer where enabled.
- Checkout.
- Assignment history.

A transfer must close the original assignment and create the destination assignment atomically.

Never create a second resident profile merely because the resident changes rooms.

## Checkout

Support:

- Checkout request.
- Inspection.
- Key return.
- Asset return.
- Damage assessment.
- Outstanding fee review.
- Deposit review.
- Financial settlement.
- Approval.
- Stay closure.
- Cleaning task.
- Bed release according to policy.

Do not silently write off outstanding balances.

---

# 16. ATTENDANCE, LEAVE, OUT-PASS, AND SECURITY DESK

Implement FR-ATT-001 through FR-ATT-010.

## Attendance

Support:

- Daily or shift-based attendance sessions.
- Resident roster.
- Present.
- Absent.
- Late.
- Approved leave.
- Unknown.
- Not applicable.
- Bulk attendance.
- Attendance correction history.
- Missing attendance exceptions.

Checked-out residents must not appear in the active roster.

Enforce uniqueness for resident/stay/session attendance records.

## Leave management

Support:

- Leave request.
- Submission.
- Approval.
- Rejection.
- Cancellation.
- Expected return.
- Actual return.
- Overdue status.
- Configurable guardian notifications.
- Overlapping leave validation.

## Movement and out-pass

Maintain independent movement events.

Record:

- Exit time.
- Expected return.
- Actual return.
- Reason.
- Verifying staff.
- Related leave approval.

Returning to the hostel must not overwrite historical attendance.

## Visitors

Support:

- Visitor registration.
- Host resident.
- Visit reason.
- Entry time.
- Exit time.
- Verification.
- Open visits.
- Duplicate open visit warning.
- Visitor pass.

## Security desk

Create a restricted operational interface.

Security staff must not automatically access:

- Resident financial information.
- Private identity documents.
- Unrelated guardian information.
- Payroll.
- Full administrative reports.

Emergency workflows must support human response, not pretend to dispatch emergency services.

---

# 17. BILLING AND FEE ENGINE

Implement FR-BIL-001 through FR-BIL-010.

Create a centralized billing domain.

Do not implement financial calculations independently inside frontend forms.

## Fee plans

Support versioned fee plans with:

- Accommodation fees.
- Admission fees.
- Mess fees.
- Optional service fees.
- One-time charges.
- Approved discounts.
- Approved fines.
- Deposit requirements.
- Billing frequency.
- Billing anchor.
- Due dates.
- Grace periods.
- Proration rules.
- Effective dates.

Historical invoices must preserve the original pricing snapshot.

Changing a fee plan must not reprice issued invoices.

## Billing calculations

Use PostgreSQL NUMERIC/DECIMAL or an approved integer minor-unit representation.

Use decimal-safe arithmetic throughout the backend.

Never use JavaScript floating-point arithmetic as the authoritative money calculation.

Support configurable:

- Calendar-based billing.
- Admission-date billing.
- Full-cycle billing.
- Actual-day proration.
- Approved fixed-divisor proration.
- Rounding policy.

## Billing runs

Implement:

- Billing cycle selection.
- Eligible stay calculation.
- Charge preview.
- Missing fee-plan warnings.
- Exclusions.
- Duplicate detection.
- Draft generation.
- Review.
- Issue confirmation.
- Job execution.
- Retry.
- Failure recovery.

Enforce unique charge keys by stay, billing cycle, and fee component.

A recurring billing retry must not generate duplicate charges.

## Invoices

Implement:

- Draft invoice.
- Invoice lines.
- Transaction-safe invoice numbering.
- Invoice issuance.
- Partial payment.
- Full payment.
- Overdue status.
- Credit notes.
- Debit notes.
- Authorized reversals.
- Printable invoice.
- Resident statement.

Issued invoices must be immutable except explicitly permitted nonfinancial metadata corrections.

Outstanding balance must be derived from actual posted allocations and credits.

Never maintain financial truth through manually editable paid/unpaid flags.

---

# 18. PAYMENTS, RECEIPTS, ADVANCES, AND DEPOSITS

Implement FR-PAY-001 through FR-PAY-010.

## Payments

Support configured tender types:

- Cash.
- Bank transfer.
- QR payment.
- Wallet.
- Card.
- Other approved methods.

Recording a manually verified payment is different from integrating an online payment gateway.

Do not claim an online transaction is successful without verified provider evidence.

Support:

- Full payment.
- Partial payment.
- Combined invoice settlement.
- Split tender.
- Invoice-specific allocation.
- Oldest-due-first allocation preview.
- Unallocated advance.
- Overpayment.
- Payment references.
- Payment evidence.
- Cashier attribution.
- Business date.

Validate allocation totals server-side.

Prevent allocations exceeding the eligible outstanding balance.

## Receipts

Implement:

- Unique receipt numbering.
- Printable receipt.
- Tender breakdown.
- Invoice allocations.
- Cashier details.
- Hostel branding.
- Reprint as copy.

Reprinting must not create another payment or receipt.

## Security deposits

Security deposits are refundable liabilities, not revenue.

Maintain:

- Deposit account.
- Deposit receipt.
- Deposit balance.
- Approved deposit application.
- Refund.
- Partial refund.
- Deposit movement history.
- Deposit reconciliation.

Prevent negative deposit balances.

## Checkout settlement

Calculate:

- Outstanding invoices.
- Unbilled charges.
- Approved prorated charges.
- Approved deductions.
- Deposit held.
- Credits.
- Net payable.
- Net refundable.

Preserve all individual financial movements.

Do not create only a net settlement record that hides the underlying accounting events.

## Refunds and reversals

Require:

- Original transaction reference.
- Reason.
- Amount.
- Approval.
- Refund method.
- Remaining refundable balance.
- Audit event.

Concurrent refund requests must not exceed the refundable amount.

Posted financial amounts and tender information must not be directly editable.

---

# 19. DOUBLE-ENTRY ACCOUNTING ENGINE

Implement FR-ACC-001 through FR-ACC-010.

This is a critical production requirement.

Do not build accounting as a simple income-minus-expense dashboard.

Implement actual double-entry accounting.

## Chart of accounts

Provide configurable accounts for:

- Cash.
- Bank.
- Payment clearing.
- Resident accounts receivable.
- Supplier accounts payable.
- Resident advances.
- Security deposit liabilities.
- Revenue.
- Operating expenses.
- Inventory where enabled.
- Fixed assets.
- Equity.
- Approved tax liabilities.
- Other approved accounts.

The actual chart of accounts and posting rules require finance approval.

## Journal invariants

Every posted journal must:

- Have a valid source.
- Have a tenant and hostel scope.
- Have a business date.
- Have an actor.
- Have a unique idempotency reference.
- Contain valid journal lines.
- Have total debits equal total credits.

Each journal line must contain debit or credit, not both.

Prevent duplicate journal posting for the same canonical source event.

## Posting examples

Invoice issuance:

```text
Debit: Resident Accounts Receivable
Credit: Accommodation / Service Revenue
```

Payment against invoice:

```text
Debit: Cash / Bank / Clearing
Credit: Resident Accounts Receivable
```

Security deposit receipt:

```text
Debit: Cash / Bank
Credit: Security Deposit Liability
```

Deposit application to an issued invoice:

```text
Debit: Security Deposit Liability
Credit: Resident Accounts Receivable
```

Deposit refund:

```text
Debit: Security Deposit Liability
Credit: Cash / Bank
```

Credit purchase:

```text
Debit: Expense / Inventory / Asset
Credit: Supplier Accounts Payable
```

Supplier payment:

```text
Debit: Supplier Accounts Payable
Credit: Cash / Bank
```

These are illustrative posting patterns. Actual accounts, tax treatment, and accounting policies must be configurable and approved.

## Financial reporting

Implement:

- General ledger.
- Trial balance.
- Resident subledger.
- Supplier subledger.
- Deposit liability register.
- Income statement.
- Balance sheet.
- AR aging.
- AP aging.
- Cash summary.
- Reconciliation reports.
- Approved cash-flow reporting where applicable.

All financial reports must reconcile to authoritative source records.

## Cashier sessions

Implement:

- Opening cash.
- Cash collections.
- Authorized cash movements.
- Expected closing cash.
- Counted closing cash.
- Variance.
- Variance approval.
- Session close.
- Closed-session restrictions.

Never modify receipts to conceal cash discrepancies.

## Accounting periods

Support:

- Fiscal years.
- Accounting periods.
- Business dates.
- Period close.
- Restricted reopening.
- Backdate approvals.
- Locked period validation.
- Reversal posting.

No transaction may silently post into a locked accounting period.

---

# 20. SUPPLIER, PROCUREMENT, AND EXPENSE MANAGEMENT

Implement FR-PUR-001 through FR-PUR-009.

Support:

- Supplier master.
- Supplier contact details.
- Payment terms.
- Supplier bill references.
- Purchase requests.
- Purchase orders.
- Approval workflows.
- Goods receipt.
- Partial goods receipt.
- Supplier bills.
- Bill matching.
- Quantity and price variance.
- Supplier payments.
- Partial payments.
- Supplier advances.
- Supplier returns.
- Debit notes.
- Expense categories.
- Expense approval.
- Attachments.
- Supplier statements.
- AP aging.

A stock purchase must not create duplicate expense and inventory postings.

Use one authoritative source transaction for related inventory and accounting movements.

Posted supplier bills and expenses must use controlled corrections or reversals.

---

# 21. MESS AND MEAL MANAGEMENT

Implement FR-MES-001 through FR-MES-010.

This is a hostel meal service module, not a restaurant POS.

Support:

- Meal types.
- Meal plans.
- Effective-dated meal eligibility.
- Breakfast.
- Lunch.
- Snacks.
- Dinner.
- Custom meals.
- Menu calendar.
- Meal schedules.
- Mess inclusion in accommodation fees.
- Separately billed meals.
- Daily expected headcount.
- Actual served meals.
- Skipped meals.
- Guest meals.
- Approved headcount override.
- Meal subscriptions.
- Opt-in and opt-out.
- Leave-related eligibility.
- Extra meal charges.
- Restricted dietary notes.
- Ingredient consumption.
- Recipes.
- Stock issues.
- Food wastage.
- Meal cost analysis.
- Resident feedback where enabled.

Expected meal headcount must be derived from active stays, effective meal plans, and approved leave or opt-out policies.

Planned ingredient consumption must not automatically decrement actual stock.

Prevent included meals from being billed twice.

Do not expose sensitive allergy information to unauthorized roles.

---

# 22. INVENTORY, STOCK, AND FIXED ASSETS

Implement FR-INV-001 through FR-INV-010.

## Item master

Support:

- SKU.
- Item name.
- Category.
- Base unit.
- Unit conversions.
- Consumable classification.
- Asset classification.
- Minimum stock.
- Active status.

## Stock locations

Support:

- Main store.
- Kitchen.
- Cleaning store.
- Maintenance store.
- Room-level locations.
- Other configured locations.

## Stock movement engine

Support immutable movements for:

- Opening stock.
- Purchase receipt.
- Stock issue.
- Consumption.
- Transfer.
- Return.
- Waste.
- Damage.
- Count adjustment.
- Reversal.

Each movement must preserve:

- Quantity.
- Unit.
- Base quantity.
- Cost basis.
- Location.
- Source.
- Actor.
- Timestamp.

Prevent negative stock by default.

Concurrent stock issues must not oversell available stock.

Stock transfers must update source and destination atomically.

## Stock counts

Support:

- Expected quantity.
- Counted quantity.
- Variance.
- Reason.
- Approval.
- Adjustment.
- Historical evidence.

Prevent committing stale stock counts after conflicting stock movements.

## Inventory valuation

Where perpetual inventory accounting is enabled, implement approved moving weighted-average valuation and ledger reconciliation.

Do not silently assume valuation, capitalization, or depreciation policies.

## Asset management

Support:

- Asset tags.
- Acquisition.
- Condition.
- Location.
- Resident/stay assignment.
- Asset handover.
- Asset return.
- Damage.
- Maintenance history.
- Transfer.
- Disposal.
- Evidence.
- Approved damage charge linkage.

Disposed assets must not be available for new assignments.

---

# 23. MAINTENANCE, HOUSEKEEPING, AND FACILITIES

Implement FR-MNT-001 through FR-MNT-009.

## Complaint management

Support:

- Resident complaints.
- Staff complaints.
- Service requests.
- Categories.
- Location.
- Urgency.
- Attachments.
- Assigned staff.
- Status history.
- Resolution evidence.
- Reopening.

## Work orders

Implement controlled lifecycle:

```text
NEW
→ TRIAGED
→ ASSIGNED
→ IN_PROGRESS
→ AWAITING_PARTS_OR_VENDOR
→ RESOLVED
→ VERIFIED
→ CLOSED
```

Support authorized reopening and cancellation.

Track:

- Assigned staff/vendor.
- Due date.
- Priority.
- Affected room/bed/asset.
- Labor.
- Materials.
- Cost.
- Notes.
- Resolution evidence.

## Housekeeping

Support:

- Room cleaning.
- Bed turnover.
- Checkout cleaning.
- Pre-check-in inspection.
- Recurring cleaning.
- Completion.
- Verification.
- Serviceability release.

Bed availability must respect active maintenance and cleaning blocks.

Do not automatically mark a checked-out bed available if required cleaning or inspection remains incomplete.

## Preventive maintenance

Support:

- Scheduled inspections.
- Recurring work orders.
- Asset maintenance.
- Water checks.
- Power checks.
- Internet checks.
- Sanitation checks.
- Fire equipment checks.
- Escalation.

Scheduled job retries must not duplicate work orders.

Preserve existing laundry functionality if valid, but reconcile it with the SRS and document any additional product scope.

---

# 24. STAFF, SHIFTS, AND PAYROLL

Implement FR-HRM-001 through FR-HRM-009.

Maintain employee identity separately from user account identity.

Support:

- Employee profiles.
- Employee codes.
- Assigned hostel.
- Employment status.
- Joining date.
- Leaving date.
- Emergency contact.
- User account linkage.
- Staff shifts.
- Roster.
- Attendance.
- Late arrival.
- Absence.
- Overtime.
- Staff leave.
- Offboarding.
- Task reassignment.
- Asset return.

## Payroll

Implement configurable payroll capabilities:

- Salary structure.
- Effective salary versions.
- Pay periods.
- Fixed earnings.
- Variable earnings.
- Approved allowances.
- Approved deductions.
- Overtime.
- Staff advances.
- Advance recovery.
- Draft payroll.
- Payroll review.
- Approval.
- Payroll posting.
- Payment.
- Payslip.
- Payroll reversal.

Prevent duplicate employee/pay-period payroll processing.

Payroll posting must integrate with the accounting engine.

Do not assume Nepal statutory deduction rates, minimum wages, or employment benefit calculations.

Keep statutory payroll functionality gated until the applicable policies receive approval.

Restrict salary and payslip information to authorized users.

---

# 25. REPORTS, DASHBOARDS, AND ANALYTICS

Implement FR-RPT-001 through FR-RPT-010.

All dashboard and report values must come from actual database records.

## Operational dashboard

Display authorized metrics for:

- Active residents.
- Current occupancy.
- Available beds.
- Reserved beds.
- Blocked beds.
- Out-of-service beds.
- Upcoming admissions.
- Upcoming checkouts.
- Attendance exceptions.
- Approved leave.
- Overdue returns.
- Pending maintenance.
- Housekeeping backlog.
- Fees issued.
- Fees collected.
- Outstanding fees.
- Deposits held.
- Cash summary.

Provide:

- Hostel scope.
- Date range.
- Business date.
- Metric definitions.
- Drill-down.
- Data freshness.
- Loading states.
- Error states.

## Occupancy calculation

Follow the SRS definition:

Operational occupancy = occupied serviceable beds / active serviceable beds × 100.

Show reserved and blocked capacity separately.

If the denominator is zero, display N/A rather than 0%.

Historical occupancy must use historical assignment intervals.

## Financial reporting rules

Clearly distinguish:

- Revenue.
- Cash collections.
- Invoice allocations.
- Outstanding receivables.
- Unapplied advances.
- Security deposit liabilities.
- Refunds.
- Expenses.
- Payables.

Never include security deposits in ordinary revenue.

Never present contracted rent, invoiced revenue, and collected cash as interchangeable metrics.

## Charts

Use Recharts or an approved existing React chart library.

Implement reusable:

- Line charts.
- Bar charts.
- Stacked bar charts.
- Donut charts.
- Area charts.
- Trend comparisons.

Use charts only when they communicate useful information.

Charts must have:

- Responsive containers.
- Accessible legends.
- Consistent typography.
- Theme-aware colors.
- Meaningful tooltips.
- Proper NPR formatting.
- Explicit empty states.
- No fabricated trend data.

## Exports

Support authorized:

- CSV.
- XLSX.
- Printable PDF.
- Financial statements.
- Operational registers.

Exported data must match active filters and authorized scope.

Prevent CSV formula injection.

Large exports must use background processing where appropriate.

---

# 26. RESIDENT AND GUARDIAN PORTALS

Implement FR-PRT requirements.

Create a distinct portal experience with restricted authorization.

## Resident portal

Support:

- Own profile.
- Current stay.
- Room and bed information.
- Fee statement.
- Invoices.
- Receipts.
- Deposit balance.
- Notices.
- Meal plan.
- Leave requests.
- Complaint submission.
- Complaint status.
- Profile correction request.
- Checkout request.

Resident requests must not directly modify authoritative financial or stay records without the required approval.

## Guardian portal

Support approved resident relationships.

Provide only information permitted by:

- Verified relationship.
- Consent.
- Hostel policy.
- Assigned permissions.

Revoking guardian access must immediately prevent protected data access.

Do not expose unrelated residents.

Do not allow identifier substitution to retrieve another person's documents or statements.

---

# 27. PUBLIC WEBSITE AND CONTENT MANAGEMENT

Preserve and improve the existing NKD Boys Hostel public website.

Convert customer-specific content into tenant-managed configuration.

Support:

- Home.
- About.
- Facilities.
- Accommodation categories.
- Approved public pricing.
- Gallery.
- Admission inquiry.
- House rules.
- Contact.
- Location.
- Privacy notice.
- SEO metadata.
- Tenant branding.
- Domain mapping.
- Preview and publish.

Public inquiries must integrate with the admissions module.

Implement:

- Server-side validation.
- Consent.
- Spam prevention.
- Rate limiting.
- Duplicate detection.
- Confirmation.

Do not expose:

- Resident identities.
- Private room assignments.
- Financial information.
- Resident documents.
- Internal operational data.

Maintain separate authentication and authorization boundaries between the public website, resident portal, and administrative console.

---

# 28. NOTIFICATIONS AND BACKGROUND JOBS

Implement durable shared notification and job infrastructure.

Support in-app notifications for:

- Admission updates.
- Leave requests.
- Leave approvals.
- Overdue returns.
- Fee reminders.
- Work assignments.
- Maintenance exceptions.
- Approval requests.
- Operational alerts.

Implement:

- Notification audience.
- Read/unread state.
- Authorized links.
- Minimal sensitive information.
- Delivery status.
- Retry.
- Failure visibility.

External messaging adapters may support approved:

- Email.
- SMS.
- WhatsApp.

Do not invent provider credentials or claim delivery without provider acknowledgment.

Use durable outbox/inbox patterns for external side effects.

Support background jobs for:

- Recurring billing.
- Reservation expiry.
- Overdue return detection.
- Scheduled maintenance.
- Notification delivery.
- Report exports.
- Document expiry reminders.
- Low-stock alerts.
- Scheduled reports.

Implement:

- Job identity.
- Idempotency.
- Lease or lock.
- Retry.
- Backoff.
- Failure status.
- Attempt history.
- Correlation ID.
- Tenant context.
- Operational visibility.

Ensure multiple application instances cannot duplicate scheduled business events.

---

# 29. CONFIGURATION AND NEPAL LOCALIZATION

Implement FR-CFG-001 through FR-CFG-009.

Use Nepal-oriented defaults:

```text
Currency: NPR
Timezone: Asia/Kathmandu
Default canonical calendar: Gregorian
```

Store timestamps consistently in UTC.

Resolve local business dates using the configured hostel timezone and approved business-day cutoff.

Support:

- Province.
- District.
- Municipality.
- Ward.
- Locality.
- Foreign addresses.
- +977 telephone numbers.
- International phone formats.
- Unicode Nepali names.
- Nepali document content.
- Configurable language catalogs.

Optional Bikram Sambat support must use verified conversion data, supported date ranges, and round-trip tests.

Do not implement approximate BS conversion.

## Configurable policies

Support effective-dated settings for:

- Branding.
- Admission requirements.
- Fee plans.
- Billing cycles.
- Proration.
- Deposit policy.
- Refund policy.
- Attendance.
- Leave.
- Visitor rules.
- Approval thresholds.
- Business day.
- Fiscal periods.
- Invoice numbering.
- Receipt numbering.
- Notification channels.
- Retention.
- Feature entitlements.

Configuration changes must preserve actor, timestamp, version, and historical values.

Do not assume Nepal PAN, VAT, TDS, IRD, statutory invoice, or payroll rules.

Statutory functionality requires appropriate professional and product-owner approval.

---

# 30. COMPLETE ADMINISTRATIVE UI/UX REFACTOR

Implement FR-UX-001 through FR-UX-009.

The existing public website and administrative console must share a consistent design language.

Do not create another generic AI-generated dashboard.

Use:

- Next.js.
- Tailwind CSS.
- Centralized CSS variables.
- Shared design tokens.
- Consistent font family.
- next/font.
- Accessible typography.
- Minimal visual styling.
- Consistent spacing.
- Neutral surfaces.
- Restrained brand accents.
- Consistent light and dark themes.

The public website may use expressive hospitality-oriented typography.

The administrative console must prioritize operational clarity and information density.

## Shared administrative shell

Implement:

- Collapsible sidebar.
- Top navigation.
- Current tenant.
- Current hostel.
- Current business date.
- Role context.
- Breadcrumbs.
- Global search.
- Notifications.
- Profile.
- Theme controls.
- Responsive navigation.

Navigation must respect both permissions and feature entitlements.

## Sidebar information architecture

Use the SRS administrative information architecture as the baseline.

```text
OVERVIEW
  Dashboard

ADMISSIONS
  Inquiries
  Residents
  New Admission
  Admission Checklist

HOSTEL
  Properties
  Buildings & Floors
  Rooms & Beds
  Bed Availability
  Reservations
  Active Stays
  Transfers
  Checkout

ATTENDANCE & SECURITY
  Roll Call
  Leave Requests
  Out-Pass
  Visitors
  Exceptions
  Incidents

FINANCE
  Fee Plans
  Billing Runs
  Invoices
  Collections
  Receipts
  Deposits
  Refunds
  Expenses
  Suppliers
  Chart of Accounts
  General Ledger
  Cashier Sessions
  Reconciliation
  Accounting Periods

MESS
  Meal Plans
  Menu Calendar
  Daily Headcount
  Meal Service
  Consumption
  Wastage

INVENTORY & ASSETS
  Items
  Stock Locations
  Stock Movements
  Stock Counts
  Purchase Orders
  Goods Receipts
  Assets

FACILITIES
  Complaints
  Work Orders
  Housekeeping
  Preventive Maintenance
  Facility Inspections

STAFF
  Employees
  Shifts & Roster
  Attendance
  Leave
  Payroll
  Staff Advances

REPORTS
  Residential Reports
  Financial Reports
  Operational Reports
  Inventory Reports
  Staff Reports
  Audit Reports

COMMUNICATIONS
  Announcements
  Notifications
  Delivery Logs

ADMINISTRATION
  Users
  Roles & Permissions
  Approval Policies
  Hostel Settings
  Feature Entitlements
  Audit Logs
  Import & Export
  Website Management
```

Adapt labels and grouping to the existing routes.

Do not expose all modules to every role.

Do not create navigation links for unfinished functionality unless clearly disabled and documented.

## Shared components

Implement reusable:

- AppShell.
- Sidebar.
- PageHeader.
- SectionHeader.
- DataTable.
- FilterBar.
- SearchInput.
- StatusBadge.
- StatCard.
- ChartCard.
- FormField.
- DateRangePicker.
- MoneyInput.
- ConfirmDialog.
- ApprovalDialog.
- EmptyState.
- ErrorState.
- LoadingSkeleton.
- Pagination.
- DetailDrawer.
- AuditTimeline.
- TransactionReview.
- DocumentPreview.
- PermissionGuard.

PermissionGuard is a presentation helper, not a replacement for backend authorization.

## UX requirements

Every management page must support applicable:

- Search.
- Filtering.
- Sorting.
- Pagination.
- Status indicators.
- Row actions.
- Loading state.
- Empty state.
- Error state.
- Permission-based actions.
- Responsive layout.
- Keyboard accessibility.

Financial and critical workflows require review and explicit confirmation.

Forms must preserve user input after recoverable server errors.

Primary workflows must remain usable at a 360 CSS-pixel viewport, apart from intentionally scrollable data tables.

---

# 31. API ARCHITECTURE

Implement FR-API-001 through FR-API-008.

Use versioned API contracts and validated server actions where appropriate.

Example API groups:

```text
/api/v1/organizations
/api/v1/hostels
/api/v1/rooms
/api/v1/beds
/api/v1/beds/availability
/api/v1/inquiries
/api/v1/residents
/api/v1/stays
/api/v1/stays/:id/check-in
/api/v1/stays/:id/transfer
/api/v1/stays/:id/checkout
/api/v1/attendance
/api/v1/leave
/api/v1/visitors
/api/v1/fee-plans
/api/v1/billing-runs
/api/v1/invoices
/api/v1/payments
/api/v1/deposits
/api/v1/refunds
/api/v1/journals
/api/v1/cash-sessions
/api/v1/reconciliation
/api/v1/suppliers
/api/v1/purchases
/api/v1/expenses
/api/v1/meal-plans
/api/v1/stock-movements
/api/v1/assets
/api/v1/work-orders
/api/v1/employees
/api/v1/payroll
/api/v1/reports
/api/v1/settings
/api/v1/audit
```

Exact routing may adapt to existing conventions.

Business contracts must remain stable.

## API rules

Every request must implement applicable:

- Authentication.
- Tenant resolution.
- Hostel scope.
- Authorization.
- Runtime validation.
- Business validation.
- Transaction handling.
- Audit context.
- Structured errors.
- Request correlation.
- Safe response serialization.

Use bounded pagination.

Allowlist sort and filter fields.

Do not expose unrestricted database queries.

Use explicit commands for:

- Approval.
- Rejection.
- Posting.
- Issuance.
- Check-in.
- Checkout.
- Reversal.
- Refund.
- Transfer.
- Period close.

Do not use generic CRUD endpoints to bypass domain transitions.

## Error contract

Implement consistent structured errors.

Example:

```json
{
  "error": {
    "code": "BED_CONFLICT",
    "message": "The selected bed is unavailable for the requested interval.",
    "fieldErrors": {
      "bedId": "Select another available bed."
    },
    "requestId": "request-id"
  }
}
```

Support appropriate HTTP status codes.

Define machine-readable errors including:

- AUTHENTICATION_REQUIRED
- PERMISSION_DENIED
- TENANT_SCOPE_INVALID
- RESOURCE_NOT_FOUND
- VALIDATION_ERROR
- BED_CONFLICT
- INVALID_STATE_TRANSITION
- PERIOD_CLOSED
- INVOICE_ALREADY_ISSUED
- INSUFFICIENT_STOCK
- VERSION_CONFLICT
- IDEMPOTENCY_CONFLICT
- APPROVAL_REQUIRED
- SELF_APPROVAL_FORBIDDEN
- REFUND_LIMIT_EXCEEDED

Do not expose stack traces, database credentials, or private internal details.

---

# 32. TRANSACTIONAL INTEGRITY AND CONCURRENCY

Implement FR-DAT and FR-TXN requirements.

Use database transactions for:

- Admission.
- Check-in.
- Bed assignment.
- Bed transfer.
- Invoice issuance.
- Payment posting.
- Deposit adjustment.
- Refund.
- Checkout settlement.
- Stock movement.
- Procurement posting.
- Payroll posting.

A failed operation must roll back all related database changes.

Implement concurrency-safe mechanisms using:

- Appropriate isolation levels.
- Row locking.
- Optimistic record versions.
- Unique constraints.
- Exclusion constraints.
- Controlled retry.

Protect against:

- Double bed booking.
- Duplicate invoice numbering.
- Duplicate billing.
- Duplicate payment posting.
- Excess payment allocation.
- Excess refund.
- Negative deposit balance.
- Negative stock.
- Duplicate payroll.
- Duplicate scheduled jobs.

## Idempotency

Retriable commands must accept or derive a stable idempotency key.

Persist:

- Tenant.
- Operation.
- Idempotency key.
- Request fingerprint.
- Result.
- Status.
- Timestamp.

The same logical request must return the original committed result.

Reusing a key with a different request payload must fail.

A dropped network response must not cause duplicate business transactions.

## External side effects

Do not treat an external provider call as part of an atomic PostgreSQL transaction.

Use durable outbox/inbox processing and reconciliation.

---

# 33. SECURITY AND PRIVACY HARDENING

Implement NFR-SEC-001 through NFR-SEC-010.

Enforce:

- HTTPS in production.
- Secure cookies.
- HttpOnly.
- Appropriate SameSite settings.
- CSRF protection.
- Secure HTTP headers.
- Input validation.
- Parameterized queries.
- Output escaping.
- Upload validation.
- Rate limiting.
- Session revocation.
- Least privilege.
- Secret management.
- Private file access.
- Tenant isolation.
- Resource ownership.
- Audit logging.
- Sensitive data redaction.

## Private documents

Store identity documents, profile evidence, sensitive attachments, and private records in approved private storage.

Implement:

- Allowed MIME types.
- File size limits.
- Content validation.
- Malware scanning or quarantine.
- Scoped storage keys.
- Short-lived authorized download access.
- Upload metadata.
- Verification status.
- Document version.
- Retention policy.

Never store sensitive identity documents in a publicly accessible Next.js static folder.

Never expose raw storage paths without authorization.

## Audit

Audit applicable:

- Authentication.
- Permission changes.
- Sensitive access.
- Exports.
- Configuration changes.
- Admission.
- Transfers.
- Checkout.
- Financial posting.
- Refund.
- Reversal.
- Approval.
- Stock adjustment.
- Support impersonation.

Audit records must preserve:

- Actor.
- Action.
- Tenant.
- Hostel.
- Resource.
- Timestamp.
- Reason.
- Result.
- Request ID.
- Relevant before/after values.

Redact passwords, tokens, document contents, and unnecessary personal information.

Implement tamper-resistant audit storage and restricted audit access.

---

# 34. PERFORMANCE AND NEXT.JS CORE OPTIMIZATION

Implement NFR-OPS performance requirements.

Optimize based on measured bottlenecks rather than arbitrary architectural complexity.

## Next.js

- Use Server Components where appropriate.
- Restrict client components to interactive functionality.
- Avoid unnecessary client-side fetching.
- Avoid duplicate API requests.
- Prevent hydration inconsistencies.
- Use appropriate streaming and loading boundaries.
- Use route-level error boundaries.
- Optimize fonts with next/font.
- Optimize suitable images with next/image.
- Lazy-load heavy charts and editors where appropriate.
- Avoid importing large libraries globally.
- Review bundle size.
- Remove unused dependencies.

## PostgreSQL

- Add indexes for frequent scoped filters.
- Avoid N+1 queries.
- Select only required columns.
- Use bounded pagination.
- Optimize expensive aggregate queries.
- Inspect query plans.
- Control connection pools.
- Move heavy exports to background jobs.
- Avoid unnecessary full-table scans.

## Caching

Do not globally cache private tenant data.

Cache keys must include all relevant tenant, hostel, authorization, and query scope.

Financial balances and operational availability must respect freshness requirements.

Invalidate relevant caches after committed mutations.

## Proposed SRS performance targets

Validate using representative load:

- Up to 1,000 residents per hostel.
- Up to 5 hostels per tenant.
- 50 simultaneous authenticated users per tenant.
- At least 12 months of operational history.
- p95 ordinary API latency at or below 750 ms server-side.
- p95 warm dashboard readiness at or below 3 seconds.
- Report job acknowledgment at or below 2 seconds.

These are proposed validation targets, not proven production SLAs.

Measure and document actual results.

---

# 35. TESTING STRATEGY

Implement NFR-QA-001 through NFR-QA-008.

Do not rely exclusively on manual browser testing.

## Unit tests

Cover:

- Fee calculation.
- Proration.
- Decimal rounding.
- Date boundaries.
- Billing anchors.
- Invoice balances.
- Payment allocation.
- Deposit settlement.
- Refund limits.
- Journal balancing.
- Stock conversion.
- Inventory valuation.
- State transitions.
- Authorization.
- Configuration versions.

## Integration tests

Use real isolated PostgreSQL test databases.

Cover:

- Database constraints.
- Transaction rollback.
- Repository behavior.
- Tenant isolation.
- Admission.
- Bed assignment.
- Billing.
- Payment.
- Deposit.
- Refund.
- Journal posting.
- Stock movements.
- Payroll.
- Audit events.

Do not use SQLite as the only substitute for PostgreSQL-specific behavior.

## Concurrency tests

Test simultaneous:

- Bed reservations.
- Bed assignments.
- Invoice issuance.
- Receipt numbering.
- Billing jobs.
- Payment allocation.
- Refunds.
- Deposit applications.
- Stock issues.
- Stock transfers.
- Payroll runs.
- Scheduled jobs.

Assert that business invariants remain valid after competing requests.

## Security tests

Test:

- Cross-tenant access.
- Cross-hostel access.
- IDOR.
- Unauthorized exports.
- Unauthorized file access.
- Role escalation.
- Disabled accounts.
- Revoked sessions.
- CSRF.
- Injection.
- XSS.
- Login abuse.
- Invalid webhook signatures.
- Self-approval restrictions.

## End-to-end tests

Implement every critical SRS use case:

### UC-01 Admission and check-in

Inquiry → Resident → Documents → Bed → Fee plan → Admission → Check-in.

### UC-02 Monthly fee cycle

Billing preview → Charge generation → Invoice issue → Journal posting → Retry.

### UC-03 Collection and reconciliation

Cashier session → Payment → Allocation → Receipt → Drawer close → Reconciliation.

### UC-04 Transfer and leave

Bed transfer → Assignment history → Leave approval → Exit → Return.

### UC-05 Checkout and deposit

Checkout request → Inspection → Settlement → Approval → Deposit application/refund → Cleaning.

### UC-06 Mess, inventory, and maintenance

Meal planning → Stock issue → Meal service → Waste → Complaint → Work order → Verification.

### UC-07 Migration and support

Validated import → Reconciliation → Cutover rehearsal → Backup/restore → Scoped support access.

For each use case, test:

- Successful execution.
- Authorization denial.
- Invalid transition.
- Duplicate request.
- Concurrent modification.
- Network failure.
- Transaction rollback.
- Audit evidence.

Use synthetic fixtures only in non-production environments.

---

# 36. FINANCIAL ACCEPTANCE TESTS

Financial implementation is not complete merely because the UI displays totals.

Create independent expected-balance tests.

For example, using the SRS checkout illustration:

```text
Security deposit held: NPR 5,000
Outstanding issued dues: NPR 1,500
Approved damage charge: NPR 500

Total approved settlement charges: NPR 2,000
Deposit applied: NPR 2,000
Remaining refundable deposit: NPR 3,000
```

Verify:

- Original invoices remain available.
- Damage charge is properly authorized.
- Deposit liability decreases correctly.
- AR is settled correctly.
- Refund is recorded separately.
- Cash/bank movements reconcile.
- Journal debits equal credits.
- Duplicate settlement is rejected.
- Approval requirements are enforced.
- Historical reports remain reproducible.

Also test:

- Partial payment.
- Split tender.
- Overpayment.
- Advance allocation.
- Partial refund.
- Payment reversal.
- Credit note.
- Locked accounting period.
- Concurrent refunds.
- Supplier payment.
- Inventory purchase.
- Stock valuation where enabled.

Reconcile:

- General ledger.
- Trial balance.
- Resident AR.
- Supplier AP.
- Deposit liabilities.
- Cash sessions.
- Inventory valuation where applicable.

No unexplained balance differences are acceptable.

---

# 37. DEPLOYMENT AND DEVOPS

Implement NFR-OPS deployment requirements.

Maintain separate environments:

- Development.
- Staging.
- Production.

Create or update:

```text
Dockerfile
.dockerignore
compose.yaml
.env.example
```

Use the existing deployment architecture where approved.

Support deployment on managed VPS/Coolify or the approved hosting environment.

Implement:

- Production build.
- Environment validation.
- Database connectivity.
- Health endpoint.
- Readiness endpoint.
- Graceful shutdown.
- Resource limits.
- Restart strategy.
- TLS.
- Domain mapping.
- Structured logs.
- Error reporting.
- Migration execution strategy.
- Controlled rollout.
- Rollback or forward-recovery procedures.

Do not deploy unapproved changes to production automatically.

Do not commit actual `.env` files, credentials, private keys, or production database URLs.

## CI pipeline

Validate:

- Dependency installation.
- Lint.
- Type checking.
- Migration compatibility.
- Unit tests.
- Integration tests.
- Security tests.
- Production build.
- Applicable end-to-end tests.

Use the existing package manager and lockfile.

Do not switch package managers unnecessarily.

---

# 38. BACKUP, RESTORE, AND DISASTER RECOVERY

Implement per-tenant recovery procedures.

Back up:

- PostgreSQL databases.
- Private files.
- File metadata.
- Required configuration.

Support:

- Encryption.
- Retention.
- Access restrictions.
- Backup status.
- Failure alerts.
- Restore documentation.
- Restore verification.

Proposed SRS pilot targets:

- RPO at or below 24 hours.
- RTO at or below 4 hours.
- Monthly availability target of 99.5%, excluding agreed maintenance.

These targets must be validated against actual infrastructure.

A backup is not considered verified until a representative restore has succeeded.

Do not claim disaster recovery readiness based solely on the existence of a backup script.

---

# 39. LEGACY DATA MIGRATION

Audit existing application data before migration.

Identify:

- Resident records.
- Hostel structures.
- Beds.
- Active assignments.
- Existing invoices.
- Payments.
- Deposits.
- Expenses.
- Suppliers.
- Stock.
- Staff.
- Documents.
- Historical records.
- Mock data.

Implement controlled migration in dependency order:

1. Tenant and organization.
2. Hostel and structural masters.
3. Users and employees.
4. Residents and contacts.
5. Stays.
6. Active bed assignments.
7. Opening AR.
8. Opening deposit liabilities.
9. Opening AP.
10. Opening general ledger.
11. Opening stock.
12. Approved historical records.
13. Private documents.

Support:

- Dry-run.
- Mapping.
- Duplicate detection.
- Row-level validation.
- Invalid interval detection.
- Orphan detection.
- Financial reconciliation.
- Import audit.
- Idempotent import.
- Failure recovery.

Do not silently coerce invalid records.

Do not migrate mock data into production as real records.

Production cutover requires approved reconciliation.

---

# 40. PRODUCT-OWNER DECISION REGISTER

The SRS contains unresolved decisions.

Create and maintain a decision register for:

- Tenant database architecture.
- Hosting.
- Data residency.
- Backup custody.
- Fee cycles.
- Proration.
- Deposit amounts.
- Refund deductions.
- Discount thresholds.
- Waiver thresholds.
- Financial approvals.
- Chart of accounts.
- Fiscal periods.
- Statutory tax configuration.
- Required resident fields.
- Minor and guardian policy.
- Identity retention.
- Attendance rules.
- Visitor rules.
- Emergency escalation.
- Payroll policy.
- Payment providers.
- Messaging providers.
- Bikram Sambat support.
- Thermal printing.
- Portal availability.
- Website publication.
- Service targets.
- Pilot cutover.

For each decision, record:

- Decision ID.
- Relevant SRS requirements.
- Question.
- Available options.
- Technical implications.
- Recommended approach.
- Risk.
- Approval status.
- Approved value.
- Effective date.

Continue implementing independent functionality while decisions are pending.

For blocked functionality, build safe configurable foundations where possible and keep the affected feature disabled until approval.

Do not invent approval.

---

# 41. IMPLEMENTATION PHASES

Follow the SRS delivery sequence.

## Phase A — Audit and platform foundation

Implement:

- Repository audit.
- SRS traceability.
- Project documentation.
- Architecture.
- Tenant isolation.
- Authentication.
- RBAC.
- Organizational masters.
- Database foundations.
- Shared UI system.
- Migration strategy.
- CI.

Exit gate:

- Tenant boundaries tested.
- Role permissions tested.
- Enabled modules have no mock-only production paths.

## Phase B — Residential core

Implement:

- Inquiries.
- Admissions.
- Residents.
- Documents.
- Rooms.
- Beds.
- Reservations.
- Stays.
- Transfers.
- Attendance.
- Leave.
- Visitors.
- Security desk.
- Operational dashboard.
- Essential reports.

Exit gate:

- Admission and check-in workflows pass.
- Concurrent bed allocation tests pass.
- Historical stay and assignment records are preserved.

## Phase C — Finance

Implement:

- Fee plans.
- Billing engine.
- Invoices.
- Payments.
- Receipts.
- Deposits.
- Refunds.
- Checkout settlement.
- Accounting.
- Expenses.
- Cashier sessions.
- Reconciliation.
- Financial reports.

Exit gate:

- Trial balance reconciles.
- AR reconciles.
- Deposits reconcile.
- Refund concurrency tests pass.
- Required finance policies receive approval before production use.

## Phase D — Operations

Implement:

- Procurement.
- Suppliers.
- Mess.
- Inventory.
- Assets.
- Complaints.
- Maintenance.
- Housekeeping.
- Staff.
- Operational reports.

Exit gate:

- Stock movements reconcile.
- Asset history is preserved.
- No duplicate accounting postings.
- Maintenance and cleaning blocks affect availability correctly.

## Phase E — Self-service and scale

Implement:

- Resident portal.
- Guardian portal.
- Public website management.
- Notifications.
- Approved external integrations.
- Advanced reporting.
- Payroll.
- Multi-hostel reporting.
- Hardened deployment.
- Backup and recovery.
- Security testing.
- Performance testing.

Exit gate:

- Privacy and isolation tests pass.
- Restore drill passes.
- Enabled provider integrations reconcile.
- Required release approvals are documented.

Implement all applicable P0 requirements first.

Implement P1 and P2 requirements systematically afterward.

Any deferred or unavailable requirement must remain visible in the traceability matrix with its reason, approval status, and planned release.

---

# 42. EXECUTION BEHAVIOR FOR THE CODING AGENT

Do not respond with only a plan.

After the initial audit, begin actual implementation.

Work in dependency order.

For every module:

1. Read the relevant SRS requirements.
2. Inspect the existing implementation.
3. Identify missing functionality.
4. Update the traceability matrix.
5. Implement database changes.
6. Implement domain rules.
7. Implement validation.
8. Implement authorization.
9. Implement transactional services.
10. Implement API contracts.
11. Implement frontend workflows.
12. Implement loading and error states.
13. Implement audit events.
14. Implement tests.
15. Run relevant checks.
16. Resolve failures.
17. Update progress documentation.
18. Continue to the next dependency-ready requirement.

Do not stop after generating database models.

Do not stop after generating API endpoints.

Do not stop after redesigning the sidebar.

Do not stop after creating empty module pages.

Do not mark a module complete because it compiles.

Complete vertical slices of working functionality.

When encountering a blocker:

- Document the blocker.
- Explain the affected requirement IDs.
- Identify the required decision or missing dependency.
- Continue with independent work.
- Do not fabricate credentials, data, integrations, or approvals.

When approaching context or execution limits, update `progress.md`, the requirements matrix, and the next actionable implementation step before stopping.

Do not claim that the entire SRS has been completed unless the implementation and verification evidence supports that claim.

---

# 43. DEFINITION OF DONE

A requirement is considered implemented only when all applicable conditions are satisfied:

- Database schema exists.
- Database constraints exist.
- Domain logic exists.
- Runtime validation exists.
- Authorization exists.
- Tenant isolation exists.
- API or server action exists.
- Frontend workflow exists.
- Error handling exists.
- Loading and empty states exist.
- Audit evidence exists.
- Unit tests exist.
- Integration tests exist.
- Concurrency tests exist where relevant.
- Acceptance criteria are satisfied.
- Documentation is updated.
- Requirement traceability is updated.

A requirement is considered verified only when its relevant tests have actually executed successfully and the evidence has been recorded.

A feature requiring product-owner, finance, legal, infrastructure, or operational approval is not automatically approved because its code exists.

---

# 44. FINAL PROJECT ACCEPTANCE

Before declaring production readiness, verify:

- All applicable P0 requirements pass.
- P1/P2 status is explicitly documented.
- No critical unresolved defects.
- No cross-tenant data leakage.
- No unauthorized financial operations.
- No duplicate financial transactions.
- No overlapping confirmed bed assignments.
- No unexplained financial reconciliation differences.
- No production mock data.
- No exposed secrets.
- No broken navigation.
- No nonfunctional enabled controls.
- No destructive unreviewed migrations.
- Security checks pass.
- Accessibility checks pass.
- Performance results are documented.
- Backup and restore have been tested.
- Deployment procedures are documented.
- UAT evidence is available.
- Product-owner approval is recorded.
- Finance approval is recorded for enabled financial rules.
- Production cutover is approved.

Provide a final implementation report containing:

- Total requirements extracted.
- Requirements implemented.
- Requirements verified.
- Requirements blocked.
- Requirements deferred.
- Requirement coverage by priority.
- Database migrations.
- Implemented modules.
- API coverage.
- Test coverage.
- Test execution results.
- Financial reconciliation results.
- Security test results.
- Performance results.
- Backup/restore results.
- Outstanding decisions.
- Known limitations.
- Remaining production risks.

Never present deployment as equivalent to production acceptance.

---

# 45. START IMPLEMENTATION NOW

Your immediate tasks are:

1. Open and read the complete SRS document at the provided absolute path.
2. Inspect the entire existing NKD Boys Hostel repository.
3. Inspect the existing Next.js application and PostgreSQL architecture.
4. Extract and catalog all SRS requirement IDs.
5. Create the requirements traceability matrix.
6. Identify existing implementation gaps.
7. Update `prompt.md` and `progress.md`.
8. Create the architecture and decision register.
9. Verify the current database schema and migrations.
10. Establish the implementation dependency order.
11. Open section 0.4, find the current day, and do its next unchecked item.
12. Stop at the end of a slice with tests passing and `progress.md` updated.

Do not ask unnecessary questions about technical decisions that can be safely resolved through repository inspection and the SRS.

Request approval only when a decision materially affects customer data, financial policy, legal compliance, destructive operations, external integrations, or production deployment.

This is a complete software engineering implementation assignment.

The goal is not a visually convincing hostel dashboard.

The goal is a secure, auditable, configurable, fully functional, SRS-driven AAYATRA Hostel Management System built on Next.js, TypeScript, Tailwind CSS, and PostgreSQL.

Implement the actual product.