# HMS Implementation Checklist

Living tracker for the transformation of the NKD Boys Hostel console from a
UI prototype into a production Hostel Management System.

Status keys: `[ ]` not started · `[~]` in progress · `[x]` done

---

## Ground rules

1. **`ready: true` is a filesystem claim.** A nav entry may only be marked ready
   once `app/admin/<module>/page.jsx` exists *and* its core workflow is wired to
   the server. Flip it in `lib/nav.js` as the last step of a module, never first.
2. **No new UI system.** Compose from `components/admin/ui.jsx` and
   `components/admin/charts.jsx`. Add a primitive only when an existing one
   genuinely cannot express the requirement, and note why in `DESIGN_DECISIONS.md`.
3. **Business logic never lives in a component.** UI -> server action / route
   handler -> Zod validation -> domain service -> Prisma transaction -> DB.
4. **Money is `Decimal` in the database.** JS floats are for display only.
5. **Nepal localisation.** NPR / Rs., `+977`, Citizenship / Passport / configurable
   ID, Nepal PAN & 13% VAT, Nepali address structure, AD dates stored with
   optional BS display. No Aadhaar, no `+91`, no INR, no Indian GST workflow.
6. **Nothing is deleted.** Residents check out, assets get damaged, invoices get
   reversed or credited. Archive and reverse; never destroy history.
7. **Permissions are enforced server-side.** Hiding a button is presentation,
   not security.

---

## Phase 0 — Audit & stabilisation  `[x]`

- [x] Full repository inspection; existing theme preserved untouched
- [x] Stale HEAN code identified (tracked in git, absent from working tree)
- [x] Mock data catalogued (`lib/data/*.js`, 1,247 lines)
- [x] Every dead href identified and repaired or gated
- [x] `lib/nav.js` readiness corrected — 12 unbuilt modules no longer claim ready
- [x] Sidebar renders unready modules and tabs as inert, not links
- [x] Jump palette, alerts, profile menu and footer filtered by route readiness
- [x] 3 ESLint errors fixed (0 errors remaining)
- [x] Production build verified green
- [x] `.next/` and `.env*` added to `.gitignore`
- [x] `git rm -r --cached .next` — untracked 1,168 committed build artefacts
- [x] PostgreSQL: local install (17.5), database `nkdboyshostel` created

---

## Phase 1 — Database, auth & server foundation  `[x]`

- [x] Added `prisma` 7.9.1, `@prisma/client`, `@prisma/adapter-pg`, `zod`,
      `@node-rs/argon2`, `dotenv`, `server-only`, `tsx`; removed unused
      `chart.js` / `react-chartjs-2`
- [x] `db:migrate` / `db:seed` / `db:studio` / `db:reset` / `db:verify` /
      `db:reset-admin` scripts
- [x] `.env.example` with `DATABASE_URL`, session secret, storage config
- [x] Prisma schema — 59 models, 52 enums, FKs, indexes, unique constraints
- [x] Initial migration `20260825085440_init_hms` (2,434 lines) applied
- [x] Database guardrails: 6 partial unique indexes, 17 CHECK constraints,
      2 append-only triggers
- [x] `lib/db.js` shared Prisma client with explicit pool + transaction options
- [x] Zod validation primitives (`lib/validation/common.js`) — Nepal phone,
      PAN, address, decimal-safe money
- [x] Result envelope + error taxonomy (`lib/server/result.js`), including
      translation of guardrail violations into domain messages
- [x] Real auth: Argon2id, DB-backed sessions, httpOnly cookie, HMAC'd token
      hash, lockout after 5 failures, forced password change
- [x] RBAC: 87 permissions, 6 system roles, `requirePermission()` server guard,
      `useCan()` / `<Can>` for rendering only
- [x] `AuditLog` writer; trail is append-only at the database level
- [x] File storage abstraction (local/S3 driver) with MIME, magic-number and
      size validation
- [x] `NumberSequence` service with `SELECT … FOR UPDATE` allocation
- [x] Demo login replaced; demo account picker removed
- [x] Seed: organisation, hostel, 4 floors, 6 room types, 22 rooms, 70 beds,
      permissions, roles, super admin, meal plans, asset categories, stock
      items, laundry prices, sequences, settings
- [x] Edge `proxy.js` bounces cookie-less requests; real check in the layout
- [x] 18/18 domain invariants verified against the live database
- [x] Auth flow verified end-to-end in a real browser
- [x] Retire `lib/data/*.js` as a source of truth — done in Phase 2; moved to
      `docs/reference/legacy-mock-data/`, zero imports remain

## Phase 2 — Rooms, residents, admission & assignment  `[x]`

- [x] `/admin/rooms` with tabs: bed-map, rooms, types, checkin
      (bookings + channels deliberately left `ready: false`)
- [x] Colour-coded bed map on `CellGrid` styling, extended from 4 states to 6
      so housekeeping condition is visible separately from occupancy
- [x] Bed states: AVAILABLE / OCCUPIED / DIRTY / BED_STRIPPED /
      MAINTENANCE_REQUIRED / OUT_OF_SERVICE, PARTIAL derived at room level
- [x] Occupancy derived from `BedAssignment` everywhere — no boolean anywhere
- [x] Guards: no double-assignment, no capacity overflow, no unavailable bed,
      no archiving a room that is occupied, no deleting one with history
- [x] `/admin/residents` with tabs: residents, guests, admissions, kyc
      (attendance is Phase 4)
- [x] 10-step admission wizard on `StepRail`, transactional commit,
      cancel confirmation, priced preview from the same service that writes
- [x] Checkout flow: remarks, proof upload, outstanding evaluation,
      Recover Money vs Continue with Due (permission-gated), turnover queued
- [x] Bed transfer preserving placement history
- [x] Resident detail `Drawer` with stays, placements, invoices, documents
- [x] Document upload + KYC verify/reject with reasons
- [x] `lib/server/money.js` — integer-paisa arithmetic, 11 unit tests
- [x] Dashboard rewritten onto the same authoritative queries; no invented
      figures where a module is not yet live
- [x] `lib/format.js` no longer pins the clock to a fixed date
- [x] 30/30 admission and checkout invariants verified against the database
- [x] Whole flow driven end-to-end in a real browser
- [x] Flipped `rooms` and `residents` nav entries to ready (3/14 modules live)

## Bug fix pass (after Phase 2)  `[x]`

Found by re-reading the domain rules against the code, then proving each one.
Every fix has a regression test so it cannot come back silently.

- [x] **Redirect loop locking users out.** A cookie whose session had expired or
      been revoked bounced between the proxy and the console layout forever
      (12+ redirects, ERR_TOO_MANY_REDIRECTS), so the user could not even reach
      the login form. Layout now redirects with `?expired=1`, which the proxy
      honours; the form explains what happened.
- [x] **Open redirect via `?next=`.** The parameter went straight to
      `router.replace`, so a crafted link sent staff off-site immediately after a
      genuine sign-in. Narrowed by `safeInternalPath`, with 12 unit tests.
- [x] **Occupied beds could vanish from the bed map.** `bedCellState` tested
      MAINTENANCE_REQUIRED before occupancy, so a bed with someone in it rendered
      as plain "maintenance". Occupancy now wins outright.
- [x] **Transfers ignored room capacity.** `transferBed` checked the target bed
      but not the room's ceiling, so a room could be filled past capacity one
      transfer at a time. Now guarded, excluding the mover's own assignment.
- [x] **A room type could be activated but never deactivated.**
      `z.coerce.boolean()` reads "false" as TRUE and skips an absent unchecked
      box. Replaced with a form-aware `checkbox` schema.
- [x] **Reconciliation failures surfaced as HTTP 500.** `assertReconciles` threw a
      bare Error; now a named `ReconciliationError` mapped to 409 RULE_VIOLATION
      with the discrepancy intact.
- [x] **Wizard could desynchronise document ids from their names.** Two quick
      uploads raced on a stale closure, so "Remove" could delete the wrong file.
      Both lists now use functional updates.
- [x] **The wizard offered beds the commit would reject.** `getAssignableBeds`
      ignored room capacity; corrected in a single extra query.
- [x] **Rounded balances misled.** `Money`/`money` gained an `exact` mode, used
      wherever figures must reconcile or be collected.
- [x] **No-permission users hit a crash page**, and the sidebar offered them
      modules they could not open. Nav entries now declare a `permission`, the
      sidebar hides what the viewer cannot use, and pages render `NoAccess`.
      Server-side checks unchanged - hiding remains courtesy, not security.
- [x] Verification suites now self-heal probe residue (bed states and squeezed
      room capacities) so a crashed run cannot corrupt later runs.

## Phase 3 — Billing, payments & accounts  `[x]`

- [x] `/admin/billing` tabs: pending, paid, payments, expenses, tax
- [x] Charge types: rent, deposit, admission fee, meals, laundry, utility,
      penalty, fine, damage, custom, and discounts gated on
      `billing.discount.apply`
- [x] Recurring monthly billing - idempotent (a stay already invoiced for the
      period is skipped) and previewable before it writes anything
- [x] Invoice statuses; drafts editable, issued invoices immutable
- [x] Void (only while unpaid) and credit notes (negative-signed invoices linked
      to the original, which is left untouched)
- [x] Receipts with allocation, oldest-due-first or split by hand
- [x] Overpayment held as resident credit rather than refused or invented as debt
- [x] Reversal: the receipt is kept and marked REVERSED, its allocations removed,
      and every affected invoice recomputes back to what it owed
- [x] Refund request -> approve -> outbound receipt
- [x] Payment modes: CASH / BANK / QR / CARD / ONLINE / CHEQUE / OTHER
- [x] ONE_SHOT and INSTALLMENT plans; instalments reconcile exactly, verified in
      integer paisa before a single row is written
- [x] `/admin/accounts` tabs: overview, credit, debit, vendors, overdue
- [x] Vendors with balances folded from unpaid expenses and unsettled orders
- [x] Expense lifecycle: record -> approve -> pay, with payment refused before
      approval
- [x] Ageing buckets and defaulters, both folded from open invoice balances
- [x] Every financial figure derived from rows; zero hard-coded aggregates,
      asserted by the verification suite against the underlying tables
- [x] 53/53 billing checks pass against the live database
- [x] Flipped `billing` and `accounts` nav entries to ready (5/14 modules live)

**Bugs found and fixed during this phase**

- [x] `voidInvoice` zeroed `balance` while leaving `grandTotal`, breaking the
      `balance = total - paid` CHECK. The database caught it. Voiding now
      preserves the figures and relies on status to exclude it from debt.
- [x] `createInvoiceSchema.innerType()` - removed in Zod 4 - threw at module
      load, taking every billing action down with a 500 before it ran.
      Recomposed from a shared base object; smoke-tested so it cannot recur.
- [x] `RecordPaymentDialog` set state synchronously inside an effect. Loading is
      now derived from whether the fetched account matches the chosen resident.

## Phase 4 — Attendance, leave & mess  `[x]`

- [x] Event-sourced `AttendanceEvent`: IN / OUT / LEAVE_STARTED / LEAVE_ENDED /
      MANUAL_CORRECTION. Nothing is ever updated - the database trigger refuses.
- [x] `foldState` derives a resident's current state from their events, treating
      corrected readings as superseded and ended leaves as spent
- [x] Board with All / In / Out / Leave filters, search, bulk roll call, export
- [x] Live feed of every movement, newest first
- [x] Corrections append and supersede; the original stays visible, struck
      through, with the correction beside it
- [x] Leave: request -> approve/reject -> return, with overlap refused, written
      application upload, expected-return time and an overdue indicator
- [x] Per-resident month calendar on the existing `MonthCalendar` primitive
- [x] `/admin/mess` tabs: menu planner, meal counts, meal plans, kitchen stock
- [x] Meal counts DERIVED: subscribers on a plan that includes the sitting,
      minus per-sitting opt-outs, minus anyone on approved leave that day
- [x] Menu planner snapshots the expected head count when a sitting is planned;
      the kitchen records what was actually served, and variance is shown
- [x] Meal plans, subscriptions and per-sitting opt-outs; cancelling ends a
      subscription rather than deleting it
- [x] Kitchen stock read-only here, because Inventory owns the movement ledger
- [x] 40/40 attendance and mess checks pass against the live database
- [x] Flipped `mess` and the residents `attendance` tab to ready (6/14 modules)

**Bug found and fixed during this phase**

- [x] `foldState` ranked a `LEAVE_STARTED` stamped at approval time above a
      backdated return, so a resident who had come back still read as away.
      Ended leaves are now discounted, and equal timestamps break ties on when
      the entry was actually made.

## Phase 5 — Inventory, complaints, maintenance, housekeeping, laundry  `[x]`

- [x] `/admin/inventory` tabs: stock, furniture & assets, suppliers, orders
- [x] Stock held as a LEDGER: every movement records the balance it produced, so
      the running total can be reconciled rather than trusted
- [x] Stock cannot be driven negative - refused with the amount actually on hand
- [x] Asset categories; each unit created as its own tracked record with a code
- [x] Allocation to a room or a specific bed; an asset cannot be in two places
- [x] Damage NEVER deletes: the asset moves to DAMAGED, keeps its purchase
      details and history, and gains a numbered report
- [x] Repair / replace / write-off decision, with repair scheduling a
      RepairRecord and a charge recorded against the responsible resident
- [x] Purchase orders with VAT; **receiving actually moves inventory** - stock
      lines raise a movement, asset lines create one record per unit
- [x] `/admin/notices` complaints tab with the full lifecycle enforced:
      OPEN -> ASSIGNED -> IN_PROGRESS -> WAITING -> RESOLVED -> CLOSED, and
      resolving refused without recording how
- [x] Maintenance with origin tracking (complaint, inspection, damaged
      furniture, housekeeping, manual) and completion refused without a record
      of what was done
- [x] `/admin/housekeeping` tabs: tasks, maintenance, daily report
- [x] Daily round generation, idempotent - a room already covered is skipped
- [x] Completing a clean sets the bed's state, which is what returns it to the
      bed map as sellable
- [x] `/admin/laundry` tabs: orders, pricing, delivery, with the full wash
      lifecycle and prices snapshotted onto each ticket
- [x] Laundry charges reach billing as a real invoice; `invoicedAt` makes
      double-billing impossible
- [x] 51/51 operations checks pass against the live database, first run
- [x] Flipped `inventory`, `housekeeping`, `laundry` and the notices
      `complaints` tab to ready (10/14 modules live)

## Phase 6 — Staff, users, reports & settings  `[ ]`

- [ ] `/admin/staff` tabs: records, schedules, payroll, attendance
- [ ] `/admin/users` tabs: users, roles, sessions, audit — with active/inactive
      accounts, session revocation, admin password reset
- [ ] `/admin/reports` — occupancy, vacancies, admissions/checkouts, residents,
      attendance, leave, rent expected, collections, overdue, payment history,
      expenses, vendor balances, inventory, damaged assets, complaints,
      maintenance, meal counts, staff; all with date filters and export
- [ ] Dashboard KPIs and reports share the same authoritative query functions
- [ ] `/admin/settings` — organisation, hostel, tax/VAT, PAN, numbering,
      payment modes, ID types, meal plans, storage

## Phase 7 — Regression, security & production readiness  `[ ]`

- [ ] Test runner wired; unit tests for money, allocation, installment
      reconciliation, occupancy derivation
- [ ] Integration tests for admission, checkout, payment, refund transactions
- [ ] Permission tests proving server-side enforcement on every sensitive write
- [ ] Every module has loading / empty / error / success states, search, filters,
      pagination, responsive layout, keyboard-accessible controls
- [ ] Dangerous actions behind `ConfirmDialog`; major workflows end in `SuccessPanel`
- [ ] Final sweep: no decorative dead buttons, no href to a nonexistent route,
      no nav item ready without its route
- [ ] Security review, rate limiting on auth, secrets handling, backup/restore notes
