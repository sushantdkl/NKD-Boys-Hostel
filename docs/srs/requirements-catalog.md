# Requirements catalogue

[AAYATRA SRS 1.0](../../AAYATRA_Hostel_Management_System_SRS_v1.0.docx), proposed on 28 December 2026. Approval pending.

Source SHA-256 `a4c409737fd4480f1dc18f96a0f828ac7a4aae97deeae470bd983b0bd0c3bef7`. The extracted statements below retain the original language. The catalogue contains 210 distinct IDs in 24 families. The extracted totals are 153 P0, 56 P1 and one P2. FR-API-002 lacks an explicit verification sentence. Its suggested check appears separately in the [JSON records](requirements.json). Sections 1, 20, 27 and 28 contain cross-cutting context, use cases and approvals without additional requirement IDs.

See [traceability](requirements-traceability.md) for implementation gaps, [decisions](../implementation/decision-register.md) for approvals and [gap analysis](gap-analysis.md) for the baseline audit.

## §2 Product boundary and stakeholders

### FR-SCP-001

**P0** Maintain a distinct hostel-mode navigation and data model; hotel reservations, nightly rate engines, restaurant table/KOT/BOT flows and salon appointments shall not appear by default.

**Verify** switching hostel contexts exposes only entitled modules.

### FR-SCP-002

**P0** Configure operation style by hostel (rent period, bed rules, leave approval, mess inclusion, deposit policies, documents, identifiers and language), with safe defaults and effective dates.

**Verify** settings changes apply prospectively and historic invoices retain their original basis.

### FR-SCP-003

**P1** Public website and resident portal shall share the same tenant branding without sharing administrative authentication scopes.

**Verify** public requests cannot retrieve protected resident data.


## §3 Organizational structure, tenancy and setup

### FR-ORG-001

**P0** Support organization > hostel/property > building/block > floor > room > bed, with stable IDs, codes unique in parent scope, display labels, status and capacity. A property may omit optional structural levels.

**Verify** duplicated bed code in one room is rejected; same code in another room is allowed.

### FR-ORG-002

**P0** Maintain organization and hostel profiles: legal/trading name, registration identifiers when applicable, address, phone, logo, timezone, currency, configurable invoice prefix, academic/session labels and accessibility notes.

**Verify** generated documents show the selected hostel's data.

### FR-ORG-003

**P0** Provide configurable room/bed categories (single, shared, dormitory, AC/non-AC or custom), facilities, gender/eligibility restrictions, tariff plans and availability rules.

**Verify** ineligible allocation fails unless an authorized override is recorded.

### FR-ORG-004

**P0** Archive rather than destroy structural records referenced by stays, invoices, inventory or audit events. Prevent deactivation that would strand an active stay; permit out-of-service designation.

**Verify** capacity excludes retired beds while historic reports remain accessible.

### FR-ORG-005

**P0** Isolate customer data. Each tenant shall use an independently authorized context and preferably separate PostgreSQL database under the existing Aayatra deployment pattern; cross-hostel access within a customer requires explicit role scope.

**Verify** direct ID access and exports cannot expose another tenant's records.

### FR-ORG-006

**P0** Only authorized administrators may add or edit hostels; assign operational users to one or several permitted hostels. Aggregate reports must respect the same scopes.

**Verify** manager A cannot see hostel B records without a grant.

### FR-ORG-007

**P1** Provision tenant onboarding through a controlled checklist: tenant identifier, database/secret, seed roles, organization settings, timezone, billing templates, branding, initial beds, opening balances and backup schedule.

**Verify** a newly provisioned tenant passes isolation and readiness tests.

### FR-ORG-008

**P1** Allow validated bulk import of floors, rooms and beds with dry-run, duplicate checks, per-row errors, rollback of failed commits and import audit.

**Verify** rerunning the same batch does not duplicate capacity.

### FR-ORG-009

**P0** Preserve configuration changes with actor, timestamp, old/new values, version and approval reference where required.

**Verify** audit export reconstructs effective policy on a prior date.


## §4 Identity, authentication and authorization

### FR-IAM-001

**P0** Provide username/email or configured phone login, secure password hashing, password reset with expiring single-use tokens, rate limits, session expiry and account disablement.

**Verify** reset invalidates the used token and disabled account loses access.

### FR-IAM-002

**P0** Enforce server-side role-based access control (RBAC) with action-level permissions and tenant/hostel scope, not merely hidden menu items.

**Verify** forbidden API call returns 403 or a non-disclosing 404 without mutation.

### FR-IAM-003

**P0** Supply configurable base roles and custom roles with permissions such as resident.read, resident.manage, stay.allocate, leave.approve, invoice.issue, payment.record, payment.reverse, journal.post, period.close, audit.read and configuration.manage.

**Verify** an authorized role change takes effect without privilege leakage.

### FR-IAM-004

**P0** Separate preparer and approver on refund, deposit release, write-off, manual journal, backdate and sensitive override where policy requires; self-approval shall be disabled by default.

**Verify** creator cannot approve their own controlled transaction.

### FR-IAM-005

**P0** Audit login, logout where observable, failed authentication patterns, permission changes, exports, sensitive access and privileged actions; redact secrets.

**Verify** an audit entry ties a permission grant to actor, target, time and result.

### FR-IAM-006

**P1** Require multi-factor authentication (MFA) for privileged users before general multi-tenant rollout; support recovery codes and revocation.

**Verify** password alone cannot complete an MFA-protected login.

### FR-IAM-007

**P0** Resident and guardian accounts may access only authorized resident records; guardian relationships require verified consent or an approved institutional policy and revocation path.

**Verify** identifier substitution cannot disclose another profile or statement.

### FR-IAM-008

**P0** Support staff invitation and onboarding, temporary access, effective access dates, role assignment and offboarding; keep former staff actors in history.

**Verify** offboarded staff cannot authenticate while their past actions remain attributable.

### FR-IAM-009

**P1** Support explicit time-limited, approved support impersonation with prominent banner, reason and audit trail; block irreversible finance actions during impersonation.

**Verify** support session expires and logs its scope.


## §5 Inquiry, admission and resident master

### FR-RES-001

**P0** Record prospective inquiry with name, contact, preferred hostel/room category, expected start, source, notes and consent; assign owner and status (new, contacted, waitlisted, offered, converted, declined, closed).

**Verify** conversion links inquiry to resident and avoids duplicate records.

### FR-RES-002

**P0** Provide assisted admission wizard: identity/contact, address, institution/course or employer, guardian/emergency contacts, required documents, stay/rate/deposit plan, bed availability, review and confirmation.

**Verify** incomplete mandatory fields block confirmation and drafts can resume.

### FR-RES-003

**P0** Store resident ID distinct from legal identity; name, optional photo, date of birth where needed, contact, local/permanent address, nationality, ID type/reference, student/employment details, preferences and status. Collect only justified fields.

**Verify** configurable mandatory fields validate locally and server-side.

### FR-RES-004

**P0** Support Nepali Citizenship/Passport or configurable institution ID; do not require Indian Aadhaar, +91, INR or GST. Support +977 and validated international phone numbers.

**Verify** Nepal-localized enrollment accepts permitted document types and formats.

### FR-RES-005

**P0** Maintain multiple emergency/guardian contacts with relationship, phone, address, notification permission and primary indicator. Sensitive medical/allergy notes are optional, purpose-limited and scoped.

**Verify** unrelated staff cannot retrieve restricted information.

### FR-RES-006

**P0** Upload permitted documents and profile photos to private object/file storage; record type, status, MIME, size, uploader, upload time, version, expiry and verification.

**Verify** unauthorized file URL fails; rejected content cannot be downloaded.

### FR-RES-007

**P0** Detect possible duplicates using normalized contact/identity references within tenant; never auto-merge identities. Merge only after review, preserving historical stays, finance links and audit.

**Verify** conflicting records are flagged and resolution recorded.

### FR-RES-008

**P0** Support lifecycle states draft, active, temporarily absent, checked out, archived; derive current stay separately.

**Verify** checkout retains resident history and readmission reuses profile.

### FR-RES-009

**P1** Support admission checklist, signed house rules, policy acknowledgment, document expiry reminders and admission agreement templates with effective version.

**Verify** record includes acknowledgment date and policy version.

### FR-RES-010

**P1** Provide resident bulk import with dry-run, mapping, normalization and explicit duplicate review; no plaintext sensitive files retained after the approved retention window.

**Verify** row-level validation errors are exportable without leaking unrelated records.


## §6 Room, bed, reservation and residential stay

### FR-STY-001

**P0** Store bed state (available, reserved, occupied, blocked, out of service, cleaning) and derive availability for a requested time interval from valid assignments and blocks. A bed may not hold overlapping confirmed assignments.

**Verify** concurrent requests for the same bed and overlapping dates yield one success only.

### FR-STY-002

**P0** Use explicit stay dates, planned exit, actual check-in/out, contract/tariff version, billing anchor, property and status (draft, reserved, checked-in, checked-out, cancelled).

**Verify** future reservation does not imply present occupancy.

### FR-STY-003

**P0** Allow room/bed search by capacity, category, eligibility, date, price and serviceability; provide floor/room views with reason-specific statuses and restricted identity display.

**Verify** results exclude unavailable beds for the selected interval.

### FR-STY-004

**P0** Reserve a bed for a prospective stay with optional expiry and deposit rule; prevent double booking; cancel/expire reservations under configured policy and preserve reason.

**Verify** expired unconfirmed reservation frees capacity without erasing payment records.

### FR-STY-005

**P0** Check in only after required documents, approvals and assignment constraints pass; display unmet financial requirements with policy-controlled override.

**Verify** successful check-in atomically activates stay, assignment and check-in event.

### FR-STY-006

**P0** Support intra-hostel bed/room transfer with effective timestamp, reason, from/to assignment history, validation and explicit billing impact.

**Verify** original assignment ends when new assignment starts; overlap is impossible.

### FR-STY-007

**P1** Support inter-hostel transfer within organization with authorized source/destination access, resident consent and finance reconciliation; distinct stay records may be required.

**Verify** destination check-in never duplicates the resident profile or deposit liability.

### FR-STY-008

**P0** Extend stay, update planned exit or cancel before check-in using permissions and effective dates.

**Verify** extension conflicting with future allocation is rejected.

### FR-STY-009

**P0** Provide checkout request, checklist, key/asset return, inspection, dues/deposit review, checkout timestamp and bed cleaning block.

**Verify** checkout frees availability only after configured inspection/cleaning rules and retains outstanding receivables.

### FR-STY-010

**P0** Prevent manual state changes that contradict active assignments; allow audited emergency block without silently evicting a resident.

**Verify** impacted active stays appear for manager resolution.


## §7 Leave, attendance and security desk

### FR-ATT-001

**P0** Configure attendance sessions (daily/shift/roll call) by hostel, roster and cutoff; record present, absent, approved leave, late, unknown or not applicable with source and timestamp.

**Verify** checked-out residents are excluded from current roster.

### FR-ATT-002

**P0** Bulk mark attendance with explicit date/session and batch preview; protect uniqueness per resident/stay/session.

**Verify** repeated submission is idempotent, and edits preserve previous mark and reason.

### FR-ATT-003

**P0** Record movement/out-pass separately from roll call: resident, exit, expected return, actual return, reason, verifier and approved leave link.

**Verify** return closes an active out-pass without changing prior roll call.

### FR-ATT-004

**P0** Manage resident leave requests (draft, submitted, approved, rejected, cancelled, returned/overdue), date/time interval, contact/destination if policy requires, approver and remarks.

**Verify** overlapping active leave requests are flagged and overdue returns surface for manager.

### FR-ATT-005

**P0** Generate missing attendance, late return and unverified absence exceptions with follow-up status, assigned staff and resolution notes. Alerts are not proof of an emergency.

**Verify** authorized operator resolves an exception without deleting source events.

### FR-ATT-006

**P1** Portal or staffed desk may submit leave, with approval and configurable guardian notification. No automated sanctions.

**Verify** leave approval updates roster projection and message entry once.

### FR-ATT-007

**P0** Maintain visitor log with visitor identity/contact only as needed, resident/host, entry time, reason category, consent/verification, pass ID and exit time.

**Verify** visitor list displays open visits and warns about duplicate unclosed visits.

### FR-ATT-008

**P0** Restrict security desk to minimum data, permitted hostel and current operational records.

**Verify** security employee cannot access full billing, private documents or unrelated contacts.

### FR-ATT-009

**P1** Maintain authorized emergency contact and incident workflow: severity, timestamp, affected persons, first response/action recorded, supervisor escalation and resolution.

**Verify** sensitive incident details are visible only to approved roles.

### FR-ATT-010

**P1** Optional QR/barcode attendance shall use revocable identifiers and authenticated staff verification; avoid exposing resident PII in token.

**Verify** tampered or revoked token fails validation.


## §8 Fees, pricing, invoices and receivables

### FR-BIL-001

**P0** Configure effective-dated fee plans: recurring accommodation, admission, mess, optional services, one-time charges, discounts, fines subject to approved policy, due date/grace and deposit. Define whether each component is included or separately billed.

**Verify** plan changes never silently reprice issued invoices.

### FR-BIL-002

**P0** Support monthly or configured billing cycle, calendar or admission-date anchor, full-cycle and explicit prorated rule (actual days or fixed divisor); define inclusive/exclusive boundaries, billing frequency and rounding.

**Verify** a mid-cycle admission generates the configured amount with visible calculation.

### FR-BIL-003

**P0** Generate draft charges for active/reserved eligible stays in batch with preview, exclusions, due dates, fee components, rate snapshot and cycle key. Confirm issuance only after validation.

**Verify** rerun of the same cycle/component/stay cannot duplicate a charge.

### FR-BIL-004

**P0** Issue immutable numbered invoices with hostel, customer/resident, stay, issue/due date, line quantities/rates/adjustments, tax configuration, total and status. Number allocation must be transaction-safe; gaps explained, not backfilled.

**Verify** duplicate concurrent issue requests return one invoice.

### FR-BIL-005

**P0** Distinguish draft, issued, partially paid, paid, overdue, voided and credited; calculate outstanding from issued amounts minus posted allocations/credits, not a manually edited flag.

**Verify** partial payment and later credit yield correct residual.

### FR-BIL-006

**P0** Apply discounts/waivers using reason, rate or amount, eligible scope and approval threshold. Negative totals are prohibited except explicitly modeled credit documents.

**Verify** unauthorized discount is rejected.

### FR-BIL-007

**P0** Correct posted charges via credit/debit note or authorized reversal referencing the original; preserve issue number, original lines and downstream ledger.

**Verify** correction changes AR and revenue with documented reversal, not deletion.

### FR-BIL-008

**P0** Support overdue list by as-of date, aging buckets, invoice/stay, guardian contact permission and follow-up actions; support disputes, payment plan and promised date without hiding arrears.

**Verify** historic aging is reproducible as of a prior date.

### FR-BIL-009

**P1** Provide recurring invoice job schedule with lease/lock, retries, per-tenant logs, alert on failure, preview and manual catch-up.

**Verify** job crash during run recovers without double billing.

### FR-BIL-010

**P0** Generate printable invoice/statement in NPR, with configured copies, hostel details and issue metadata. Do not label it a statutory tax invoice until applicable registration, format and reporting are approved.

**Verify** rendering matches persisted totals.


## §9 Payments, deposits, refunds and checkout settlement

### FR-PAY-001

**P0** Record cash, bank transfer, QR/wallet, card or configured tender with payer, resident/stay, amount, timestamp, business day, external reference and cashier.

**Verify** noncash evidence/reference rules are enforced by tender.

### FR-PAY-002

**P0** Support partial collection, combined invoice settlement, split tender, invoice-specific allocations and unapplied advances. Disallow allocation beyond remaining balance; default oldest eligible due first with cashier preview.

**Verify** allocations plus unallocated amount equal payment total.

### FR-PAY-003

**P0** Issue uniquely numbered receipts with payment breakdown, invoice allocations, payer, hostel and cashier; print and reprint as copy.

**Verify** reprint cannot create a second payment or receipt.

### FR-PAY-004

**P0** Maintain refundable security deposits as liability balances linked to resident/stay, distinct from fee revenue; receive, hold, apply with approval, refund and reconcile.

**Verify** receiving a deposit increases cash/bank and liability, not income.

### FR-PAY-005

**P0** Handle deposit application to legitimate outstanding invoices or documented damages through an approved settlement decision; preserve itemized evidence and balance.

**Verify** liability decreases only by approved applied/refunded amount.

### FR-PAY-006

**P0** Refund or reverse a posted transaction using original transaction reference, amount, reason, approval, method and audit; enforce remaining refundable balance and reconciliation checks.

**Verify** two concurrent refunds cannot exceed the refundable amount.

### FR-PAY-007

**P0** Checkout settlement shall display remaining fees, unbilled/prorated charges, approved deductions, refundable deposit, credits and net due/refund. Generate statement and allow configured due carry-forward with manager approval; never silently write off.

**Verify** the computed settlement ties to AR and liability ledger.

### FR-PAY-008

**P0** Handle advance payment and overpayment as separate liability/credit balance according to approved accounting policy; allocate later with traceable links.

**Verify** prior advance is applied once, not recognized twice.

### FR-PAY-009

**P1** For integrated payment gateways, accept signed verified callbacks, unique provider transaction ID and idempotent settlement; pending/rejected/refunded states remain distinct.

**Verify** duplicate or forged callbacks cannot mark invoice paid.

### FR-PAY-010

**P0** Record payment reference edits only as controlled metadata corrections; no direct edits to posted amount or tender.

**Verify** monetary adjustment requires reversal/replacement and a reason.


## §10 Accounting, cash controls and reconciliation

### FR-ACC-001

**P0** Maintain configurable chart of accounts (cash, bank/clearing, receivables, advances, security deposits, supplier payables, inventory if perpetual, revenue categories, expenses and equity). Codes and posting rules are owner/accountant-approved.

**Verify** a transaction resolves to permitted active accounts.

### FR-ACC-002

**P0** Post balanced double-entry journals atomically with source type/ID, tenant, hostel, business date, currency, actor and idempotency key; journal lines have debit or credit, not both.

**Verify** unbalanced journal and duplicate source posting rejected.

### FR-ACC-003

**P0** Issue fee invoice: debit resident AR and credit relevant income/tax liability as configured; collection: debit tender asset/clearing and credit AR (or appropriate advance). Deposit receipt: debit tender asset and credit deposit liability.

**Verify** line postings reconcile to source totals.

### FR-ACC-004

**P0** Expense/purchase posting shall distinguish cash, bank, AP and stock where enabled; include vendor, category, bill reference, attachments and approval.

**Verify** credit purchase increases AP; payment reduces AP without repeating expense.

### FR-ACC-005

**P0** Maintain resident and supplier subledgers, deposit liability register, general ledger, trial balance, income statement and balance sheet; drill down to source records.

**Verify** AR/AP/deposit control account reconciles to subledger on selected date.

### FR-ACC-006

**P0** Open and close cashier sessions with opening cash, authorized cash movements, expected cash, counted cash, variance and approval; lock closed session and business day subject to policy.

**Verify** discrepancy is recorded explicitly, not used to change receipts.

### FR-ACC-007

**P0** Support bank/QR/card clearing reconciliation with statement import, matching, partial match, unmatched lines and variance resolution.

**Verify** same bank line cannot be reconciled twice without authorized undo.

### FR-ACC-008

**P0** Support period close, reopening by restricted approval, date locks, correction/reversal and audit. Never silently post to a locked period.

**Verify** backdated source and journal posting return clear period-closed error.

### FR-ACC-009

**P1** Manual journal entry requires balanced lines, supporting reason, approval, accounting date and reversal option; restricted operations cannot bypass subledger controls.

**Verify** unauthorized control account manual journal fails.

### FR-ACC-010

**P1** Track budget versus actual by hostel/category and fiscal period; optional cash-flow statement and consolidated reports by reporting scope.

**Verify** cross-hostel totals match the included hostels without double counting.


## §11 Supplier, procurement and expense management

### FR-PUR-001

**P0** Maintain vendor profiles, contact, address, registration/tax identifiers when required, payment terms, bank reference and active status.

**Verify** archived vendor cannot be selected for new purchase but prior bills remain available.

### FR-PUR-002

**P0** Capture direct purchase/expense with hostel, location, vendor, bill number/date, item or service, quantity, unit, unit price, discounts, authorized taxes, total, attachments and payment terms.

**Verify** totals recalculate server-side and duplicate vendor bill is flagged.

### FR-PUR-003

**P0** Distinguish goods receipts, consumable stock, furniture/asset acquisition and service expense; prevent double posting between goods and expense records.

**Verify** stock receipt and related journal derive from same source exactly once.

### FR-PUR-004

**P1** Support request > purchase order > approval > goods receipt > supplier bill > payment; support partial receipts and bill matching, outstanding quantity and approved variance.

**Verify** invoice quantity/price over tolerance cannot auto-post.

### FR-PUR-005

**P1** Support supplier returns/debit notes with linked receipt and quantities no greater than eligible returned stock; reconcile payable credit.

**Verify** inventory and AP both reflect confirmed return.

### FR-PUR-006

**P0** Expense categories may include utilities, rent, repairs, salaries, Internet, cleaning, food, transport and other configurable expenses; require purpose, date, hostel and evidence according to threshold.

**Verify** manager sees pending controlled expenses.

### FR-PUR-007

**P0** Maintain supplier invoice status, due date, outstanding, payment allocation and aging; allow partial payment and approved advance.

**Verify** unpaid bills appear in AP aging and paid bills do not.

### FR-PUR-008

**P1** Export supplier statement with opening balance, invoices, payments, credits and closing balance for any date range; support account reconciliation.

**Verify** statement agrees with AP subledger.

### FR-PUR-009

**P1** Configure procurement approvals by value, category and requester scope; maker/checker rules prevent self-approval.

**Verify** approvals are logged and declined requests do not post.


## §12 Mess, meal plans and consumption

### FR-MES-001

**P0** Configure meal types (breakfast, lunch, snack, dinner or custom), menu/calendar, service schedule, eligibility and whether included in tariff or billed separately.

**Verify** date-effective plan determines eligible residents.

### FR-MES-002

**P0** Build daily expected headcount from active stays, approved leave/mess opt-out rules and eligibility, with manager override and visible reason.

**Verify** headcount separates expected, served, skipped and guest meals.

### FR-MES-003

**P0** Record actual meal service in bulk or resident-level where needed, with service date/meal type, server, source and counts; prevent duplicate service key.

**Verify** re-submission updates only through controlled correction.

### FR-MES-004

**P1** Support meal preference/allergy alerts restricted to authorized mess staff, using minimum necessary details; avoid treating software as medical safety guarantee.

**Verify** dietary note never appears in public website or unrelated reports.

### FR-MES-005

**P0** Issue chargeable extra meal/guest service from recorded events or approved manual charge; do not bill included meals twice.

**Verify** daily charge generation rerun is idempotent.

### FR-MES-006

**P1** Support mess subscription/opt-in/out, effective dates, leave-related credit rules and cancellation deadline.

**Verify** eligible charge and credit calculations use versioned policy.

### FR-MES-007

**P1** Maintain recipes or consumption standards for ingredients, units and planned portions; compare expected with actual issue quantity and record variance.

**Verify** planned consumption does not itself decrement stock until posting actual issue.

### FR-MES-008

**P0** Track meal purchasing and stock issue, spoiled/wasted food with reason and responsible staff; link to inventory movement and expense accounting if enabled.

**Verify** waste reduces stock and is included in wastage report.

### FR-MES-009

**P1** Produce meal cost per served meal, food consumption trends, expected vs actual count and mess fee collection; show methodology and period.

**Verify** zero served meals yields N/A per-meal cost.

### FR-MES-010

**P2** Resident meal reservation/feedback portal may offer configurable cutoff, cancellation and aggregated satisfaction report.

**Verify** one resident cannot read another's submissions.


## §13 Inventory, stock and fixed assets

### FR-INV-001

**P0** Maintain item master with SKU/code, name, category, base unit, conversion factors, stock type, minimum quantity and active status; distinguish consumables from individually tracked assets.

**Verify** configured conversion produces correct base quantity.

### FR-INV-002

**P0** Manage stock locations such as main store, kitchen, cleaning store, maintenance store and room; scoped balances are derived from movements.

**Verify** stock transfer reduces origin and increases destination atomically.

### FR-INV-003

**P0** Post immutable stock movements: opening, purchase receipt, consumption/issue, transfer, return, waste, damage, count adjustment and reversal; include timestamp, quantity, unit/base quantity, cost basis, location, source and actor.

**Verify** movement history reconstructs balance.

### FR-INV-004

**P0** Enforce concurrency-safe stock updates; disallow negative stock by default, with explicit supported override and approval if policy permits.

**Verify** concurrent issues greater than available balance do not both succeed.

### FR-INV-005

**P1** Implement moving weighted-average valuation if perpetual inventory accounting enabled; calculate before/after quantity and value, link journals; handle zero quantity, returns and price variance under approved policy.

**Verify** closing inventory valuation agrees to control GL within rounding tolerance.

### FR-INV-006

**P0** Support stock counts with expected/count/variance, reason, approval and adjustment history; prevent concurrent count commit from using stale baseline.

**Verify** discrepancy stays pending until authorized.

### FR-INV-007

**P1** Track lot/batch, expiry, received date and suggested first-expiry-first-out issue for perishable goods.

**Verify** expired stock cannot be issued for consumption without restricted corrective action.

### FR-INV-008

**P0** Maintain room/bed furniture and assets with asset tag, acquisition, condition, location, assigned resident/stay where applicable, issue/return inspections, maintenance and disposal status.

**Verify** transfer history is retained; disposed asset not assignable.

### FR-INV-009

**P1** Support signed asset handover, loss/damage assessment, photos, approved charge linkage and repair/disposal.

**Verify** evidence-backed damage charge references asset and original stay.

### FR-INV-010

**P1** Low-stock and expiry alerts, reorder suggestions and asset-condition reports shall respect location permissions.

**Verify** disabled items excluded from reorder recommendations.


## §14 Maintenance, housekeeping and facilities

### FR-MNT-001

**P0** Accept complaints or service requests from staff and eligible resident portal with category, location, description, attachments, urgency, reported date and reporter; protect sensitive content.

**Verify** requester sees own ticket only.

### FR-MNT-002

**P0** Status lifecycle: new, triaged, assigned, in progress, awaiting parts/vendor, resolved, verified, closed, reopened/cancelled. Require reason for rejection, cancellation and reopening.

**Verify** invalid transition fails.

### FR-MNT-003

**P0** Assign work orders to scoped staff/vendor with priority, due date, instructions and affected room/asset; record progress, materials, labor, cost, notes and resolution evidence.

**Verify** assigned employee accesses task but not unrelated private resident records.

### FR-MNT-004

**P0** Mark affected bed/room temporarily out of service with effective interval and reason; prevent new assignments during block and alert manager for active residents.

**Verify** maintenance block affects availability but not historical occupancy.

### FR-MNT-005

**P0** Track room cleaning and inspection tasks before check-in/after checkout, recurring housekeeping and completion evidence.

**Verify** room/bed becomes serviceable only after required sign-off when policy enabled.

### FR-MNT-006

**P1** Schedule preventive maintenance by asset or hostel location, recurrence, checklist and next due date; create idempotent job occurrences.

**Verify** schedule rerun never creates duplicated task.

### FR-MNT-007

**P1** Support damage assessment with photos, estimated/actual cost, responsibility determination, dispute and approved charge reference.

**Verify** report alone cannot generate financial charge without authorization.

### FR-MNT-008

**P1** Generate SLA report: time to acknowledge, time to resolve, backlog, overdue and reopening rate by category and location.

**Verify** cancelled tickets are excluded from resolution metric with definition displayed.

### FR-MNT-009

**P1** Record common facility checks (water, power, Internet, sanitation, fire equipment) with schedule, status and escalation; no claim that checklist guarantees regulatory compliance.

**Verify** failed check creates actionable exception.


## §15 Staff, shifts and payroll

### FR-HRM-001

**P0** Maintain staff profiles with employee code, contact, role, employment status, assigned hostel, emergency contact where justified, joining/leaving dates and access link.

**Verify** user account and employee identity remain distinct.

### FR-HRM-002

**P0** Configure staff shifts and roster assignments; support actual attendance, late/absent/leave and approved overtime with times.

**Verify** overlapping incompatible shifts are flagged.

### FR-HRM-003

**P1** Staff leave requests include interval, leave type, approver, balance if configured and status.

**Verify** approved leave updates roster; rejection retains reason.

### FR-HRM-004

**P1** Configure salary structures, pay period, fixed/variable components, approved allowances, deductions and overtime formula; avoid inferred statutory deduction rates.

**Verify** payroll calculation uses effective salary version.

### FR-HRM-005

**P1** Support monthly draft payroll with earnings, deductions, advances, net pay, attendance review, approval and payment state.

**Verify** payroll run has unique employee/period and cannot double-pay.

### FR-HRM-006

**P1** Track staff advances with issue, recovery allocation and outstanding balance; prevent recovery exceeding remaining advance absent authorized correction.

**Verify** advance recovery reduces outstanding without double expense.

### FR-HRM-007

**P1** Post approved payroll journal to salary expense/liabilities, and payment journal to tender asset; void/reversal requires approval.

**Verify** payroll report agrees to ledger.

### FR-HRM-008

**P1** Produce restricted payslip, payroll summary, staff attendance, overtime and leave reports; mask sensitive salary fields from operations staff.

**Verify** staff user cannot access another employee's payslip.

### FR-HRM-009

**P0** Offboarding shall deactivate access, reassign open tasks, record asset returns and retain legally/policy-required employment and financial history.

**Verify** revoked sessions cannot access APIs.


## §16 Dashboards, reports and analytics

### FR-RPT-001

**P0** Dashboard shall show date range and hostel scope with occupancy, active residents, available/blocked beds, admissions/checkouts, fees issued/collected/outstanding, approved leave, attendance exceptions, pending maintenance and cash summary where authorized.

**Verify** figures drill down to source records.

### FR-RPT-002

**P0** Distinguish accrual revenue (issued/credited net amounts), actual payment collections, unapplied credits, deposits received/held and refunds; never sum deposits as income.

**Verify** collection and revenue reconcile separately.

### FR-RPT-003

**P0** Operational reports: bed availability/occupancy by floor/room/date, upcoming admissions/exits, resident register, stay/transfer history, leave and attendance, visitor register and incident summary.

**Verify** historical snapshots use actual event dates.

### FR-RPT-004

**P0** Financial reports: fee register, receipts and split tenders, unpaid/overdue invoices, AR aging, resident statement, deposit register, cash session/variance, expense summary, AP aging, supplier statement, GL and trial balance.

**Verify** date filters and balances reconcile.

### FR-RPT-005

**P1** Accounting reports: income statement, balance sheet, cash-flow where implemented, tax configuration and audit exports, inventory valuation vs GL and period close checklist.

**Verify** restricted finance reports require permissions.

### FR-RPT-006

**P1** Mess/inventory reports: planned vs served, meal charges, stock balance/movements, stock count discrepancies, reorder/expiry, wastage, issue/asset registers and asset damage.

**Verify** quantities show base units and source links.

### FR-RPT-007

**P1** Maintenance/HR reports: work backlog, overdue, cost, closure time, asset work history, staff roster/attendance and payroll where enabled.

**Verify** no salary data leaks to maintenance role.

### FR-RPT-008

**P0** Apply consistent timezone, as-of date, currency, financial period and tenant/hostel scope to UI/export; clearly distinguish zero from missing/not applicable.

**Verify** UI and export match filters.

### FR-RPT-009

**P0** Export authorized rows in CSV/XLSX and printable PDF where appropriate, with headings, timestamp, filters, totals and page numbers; protect CSV formula injection and sensitive exports.

**Verify** forbidden export returns no file.

### FR-RPT-010

**P1** Allow scheduled owner reports and saved filters with scope revalidated at delivery.

**Verify** revoked user no longer receives reports.


## §17 Resident/guardian portal, public website and communication

### FR-PRT-001

**P1** Resident portal shall display own stay, permitted profile data, fee statement, invoices/receipts, deposit balance, notices, meal plan, leave requests and complaint status.

**Verify** all queries enforce resident ownership.

### FR-PRT-002

**P1** Guardian portal shall show only allowed resident data per linked relationship, consent and policy, with restricted attendance/leave/fees and emergency contact view.

**Verify** revocation immediately denies protected access.

### FR-PRT-003

**P1** Resident may request profile correction, leave, maintenance or checkout; changes requiring approval shall remain pending.

**Verify** submitting a request does not directly alter authoritative financial or stay records.

### FR-PRT-004

**P1** Public site pages: home, about, hostel facilities, accommodation categories, fees (approved public pricing), gallery, admission inquiry, house rules summary, contact/location and privacy notice.

**Verify** no private resident/room occupancy identities are published.

### FR-PRT-005

**P1** Public inquiry submission validates required details, consent, spam rate limits and confirmation; staff can convert inquiry inside HMS.

**Verify** repeat submission can be identified without duplicate admission.

### FR-PRT-006

**P1** Configure tenant logo, colors, contact, public content, SEO metadata and domain; preview and publish with editor roles.

**Verify** publishing affects only the assigned tenant.

### FR-PRT-007

**P0** In-app notifications shall include status change, overdue fees for authorized staff, leave/return exception, work assignment and approval.

**Verify** message contains minimum necessary details and links respect permissions.

### FR-PRT-008

**P1** Email/SMS/WhatsApp or other messaging connectors may be added with consent, templates, delivery status, suppression, retry and opt-out as applicable.

**Verify** retry does not duplicate a delivered logical message and provider failure does not roll back source transaction.

### FR-PRT-009

**P1** Support announcements by hostel, resident group or staff audience with publish/archive dates and optional acknowledgment.

**Verify** unassigned audience cannot read restricted notice.

### FR-PRT-010

**P1** Provide an explicit delivery log and avoid claiming external message delivery without provider acknowledgment.

**Verify** queued, sent, delivered where available and failed are distinguishable.


## §18 Administration, configuration and localization

### FR-CFG-001

**P0** Maintain versioned settings for branding, fee policies, billing cycles, deposit, admission documents, attendance, visitor policy, approval thresholds, notification channels, report defaults and feature entitlements.

**Verify** change history and effective date are retrievable.

### FR-CFG-002

**P0** Use Nepal default NPR with decimal-safe money arithmetic; display currency on financial screens and documents. Store timestamps in UTC with hostel timezone default Asia/Kathmandu and show local business dates.

**Verify** day-boundary reports agree across UI/API.

### FR-CFG-003

**P0** Support Gregorian dates universally; optional Bikram Sambat (BS) display/input must use verified conversion data, validated range and round-trip tests. Preserve canonical dates and distinguish display from accounting date.

**Verify** conversions around month/year boundaries are tested.

### FR-CFG-004

**P0** Configurable Nepali address fields (province, district, municipality/local level, ward, locality) plus foreign address support. Do not require India-specific fields.

**Verify** localized records can be saved without forced foreign format.

### FR-CFG-005

**P0** Use supported Unicode names, addresses and document templates; optional Nepali language interface via localized message catalog rather than database schema changes.

**Verify** Unicode round-trip works throughout UI, CSV and print.

### FR-CFG-006

**P0** Generate unique identifiers using tenant/hostel-scoped sequences and immutable business codes for resident, stay, invoice, receipt, work order and stock document.

**Verify** concurrent number allocation is safe.

### FR-CFG-007

**P0** Allow business day cutoffs, accounting period lock, fiscal-year template and document prefixes with controlled transition.

**Verify** prior issued numbers and dates remain unchanged after configuration update.

### FR-CFG-008

**P1** Capability entitlements shall enable/disable modules and limits without deleting data or bypassing RBAC; record entitlement history and grace behavior.

**Verify** disabled module cannot be mutated via direct API.

### FR-CFG-009

**P0** Provide data import/export settings, retention policy and administrative audit; dangerous operations require confirmation and approval.

**Verify** action with irreversible effect cannot be performed by generic receptionist role.


## §19 System navigation and user experience

### FR-UX-001

**P0** Preserve consistent visual theme from the existing hostel console; use accessible contrast, labels and semantic controls, with responsive desktop/tablet/mobile layouts.

**Verify** primary workflows remain usable at 360 CSS-pixel viewport without horizontal page scrolling, aside from explicitly scrollable tables.

### FR-UX-002

**P0** Use visible current tenant/hostel, business date, role context, search and navigation breadcrumbs where needed.

**Verify** switched scope refreshes results and cannot keep stale cross-hostel data.

### FR-UX-003

**P0** Forms shall provide validation inline and server errors with actionable messages, safe defaults, required indicators, unsaved-change warning and accessible focus.

**Verify** invalid bed allocation clearly identifies conflict and leaves draft intact.

### FR-UX-004

**P0** Lists support scoped search, filter, sort, pagination, status, empty/loading/error states and permission-based actions.

**Verify** filters persist in navigation where sensible, and large data lists paginate.

### FR-UX-005

**P0** Multi-step flows shall show summary/review before admission, allocation, billing, refund, checkout and adjustment; financial totals derived on server, with explicit confirmation.

**Verify** review agrees with committed record.

### FR-UX-006

**P0** Use text plus color for statuses; avoid ambiguous destructive buttons; show reason and effect before void/reversal.

**Verify** operator can distinguish reserved, occupied and blocked without color alone.

### FR-UX-007

**P0** Keyboard navigation, visible focus, meaningful labels, accessible modal focus and screen-reader-friendly errors; target WCAG 2.2 AA where feasible, verified for key flows.

**Verify** complete admission and payment review using keyboard.

### FR-UX-008

**P0** Provide print-friendly invoices, receipts, statements, admission forms, visitor/asset handover slips where needed; preserve legibility, page break and copy marking.

**Verify** test configured A4 and optional thermal layouts against persisted data.

### FR-UX-009

**P1** Dashboard widgets configurable by role; no pseudo-live or mock values in production.

**Verify** stale/failure indicators show data freshness, and only real database records appear.


## §21 Data architecture and logical entity model

### FR-DAT-001

**P0** Enforce foreign keys, unique keys, nonnegative monetary bounds where appropriate, valid date intervals and permitted state transitions server-side/database-side.

**Verify** direct invalid insert or transaction cannot violate core constraints.

### FR-DAT-002

**P0** Store money using fixed precision decimal or integer minor units; no floating-point money. Persist rounding and version snapshot.

**Verify** all document totals reconcile exactly.

### FR-DAT-003

**P0** Persist created/updated timestamp, actor/source and record version; immutable postings/events remain append-only or reversed.

**Verify** audit trace links source to resultant records.


## §22 State machines and transaction rules

### FR-TXN-001

**P0** Use database transaction for each admission/check-in, bed transfer, invoice issue, payment posting, deposit adjustment, stock movement, payroll posting and checkout settlement.

**Verify** induced failure halfway rolls back all related database writes.

### FR-TXN-002

**P0** Use unique idempotency keys for retriable mutations and jobs; key scope includes tenant and operation; persist request fingerprint/result, reject mismatched reused key.

**Verify** same retry returns original response without duplicate side effects.

### FR-TXN-003

**P0** Prevent race conditions via appropriate row locking, version checks or PostgreSQL exclusion constraints.

**Verify** competing allocation/collection/refund/stock issues maintain constraints under concurrent test.

### FR-TXN-004

**P0** External messages and payment integrations shall use durable outbox/inbox with reconciliation; no external side effect is treated as atomically committed by PostgreSQL alone.

**Verify** provider outage leaves recoverable queue and accurate transaction.

### FR-TXN-005

**P0** Reversal references original source and uses approved effective posting date; preserve previous documents and immutable audit.

**Verify** report as of earlier date does not change after later-dated correction.


## §23 Interfaces, application architecture and API contracts

### FR-API-001

**P0** Use versioned HTTP API/server actions with canonical JSON schema, validation, authorization, audit context and structured errors.

**Verify** malformed payload returns field-level details without internal stack/secrets.

### FR-API-002

**P0** Example resources: /api/v1/residents, /hostels, /rooms, /beds/availability, /stays, /stays/{id}/check-in, /transfers, /attendance, /leave, /invoices, /billing-runs, /payments, /deposits, /checkout, /stock-movements, /work-orders, /reports and /settings. Exact routing may adapt to existing code; business contracts are stable.

**Verify** _No verification sentence supplied in the source._

### FR-API-003

**P0** Mutations require authenticated principal and scoped context; use POST for commands, PATCH for permitted draft/edit, and explicit POST reversal/approval actions instead of DELETE for posted records.

**Verify** direct endpoints enforce same rules as UI.

### FR-API-004

**P0** Read APIs support bounded pagination, sort and filter allowlists; report exports use authorized query snapshots and async jobs for large requests.

**Verify** max page size and export scope enforced.

### FR-API-005

**P0** Error contract includes machine code, safe message, optional field errors, request ID; use appropriate HTTP 400/401/403/404/409/422/429/5xx. Examples: BED_CONFLICT, PERIOD_CLOSED, INVOICE_ALREADY_ISSUED, INSUFFICIENT_STOCK, VERSION_CONFLICT.

**Verify** error handling is consistent.

### FR-API-006

**P0** Financial and assignment command responses include canonical ID, state, committed totals/version and source links; client must not assert success before confirmed response.

**Verify** network retry can retrieve committed result.

### FR-API-007

**P1** External adapters isolate messaging, payment, website and accounting export integrations; store secrets securely, verify inbound signatures, apply timeout, retry/backoff and reconciliation.

**Verify** provider failure is observable and does not corrupt internal state.

### FR-API-008

**P0** Maintain versioned schema migrations and test fixtures. No destructive database migration without reviewed backup, rehearsal and rollback/forward recovery plan.

**Verify** migrate representative prior version and compare control totals.


## §24 Security, privacy, audit and accessibility

### NFR-SEC-001

**P0** Enforce HTTPS in production, secure HttpOnly/SameSite cookies where session cookies used, CSRF defenses, secure headers, input validation, parameterized database access, output escaping and upload validation.

**Verify** security regression tests cover injection, XSS, CSRF and broken access control.

### NFR-SEC-002

**P0** Apply least privilege to DB/application/service accounts; credentials and signing secrets outside source, never in browser bundles/log files. Rotate compromised keys and support session revocation.

**Verify** secret scan and configuration review pass.

### NFR-SEC-003

**P0** Validate tenant/hostel context on every request/job/storage key; prevent IDOR, cached-data crossover and unauthorized aggregate/export.

**Verify** automated adversarial cross-tenant tests cover every sensitive endpoint.

### NFR-SEC-004

**P0** Encrypt transport and protect backups/storage at rest according to deployment capability; private files require scoped short-lived access; scan uploads and enforce file type/size.

**Verify** direct unauthenticated upload/download fails.

### NFR-SEC-005

**P0** Minimize personal data, especially youth residents, emergency contacts and health notes; define purpose, access, permissible collection, retention/deletion or anonymization, and consent/guardian relationship where applicable.

**Verify** policy-approved export and erasure requests are logged; financial retention constraints respected.

### NFR-SEC-006

**P0** Maintain tamper-resistant audit of sensitive reads/exports, state changes, approvals/reversals, actor, scoped resource, timestamp, reason and request/correlation ID. Mask secret values and identity/document content; restrict audit exports.

**Verify** authorized auditor reconstructs transaction timeline.

### NFR-SEC-007

**P0** Protect login and public inquiry with rate limits and abuse monitoring; privileged actions require re-authentication where configured.

**Verify** brute-force simulation triggers bounded responses without account enumeration.

### NFR-SEC-008

**P0** Establish incident response: containment, credential rotation, scope determination, evidence preservation, responsible-party notification and recovery according to approved plan.

**Verify** tabletop exercise completed.

### NFR-SEC-009

**P1** Regular dependency vulnerability review, patching, threat modeling and independent security assessment before broad rollout.

**Verify** critical findings closed or explicitly accepted by accountable owner; unresolved critical isolation flaws block release.

### NFR-SEC-010

**P0** Target accessibility of core flows: keyboard, focus, contrast, labels, error announcement, zoom and reduced-motion support.

**Verify** manual assistive technology and automated accessibility checks.


## §25 Performance, reliability, deployment and operations

### NFR-OPS-001

**P0** p95 authenticated list/detail/ordinary mutation API latency <= 750 ms server-side under baseline load; p95 dashboard ready <= 3 s for warm representative data and network; report jobs acknowledge <= 2 s. Measure p99 and failures; confirm capacity separately.

**Verify** load-test report with profile and results.

### NFR-OPS-002

**P0** Paginate/filter server-side, index frequent scoped filters and avoid N+1 queries; background heavy exports and billing, and limit database connection pools.

**Verify** query plans and load tests meet agreed targets without resource saturation.

### NFR-OPS-003

**P0** Target service availability 99.5% monthly excluding agreed maintenance, with monitoring of uptime, latency/errors, resource health, slow queries, queue age and backup results.

**Verify** dashboard and alert routing demonstrated.

### NFR-OPS-004

**P0** Back up tenant PostgreSQL databases and private file metadata/files with encryption, retention and access rules; initial target RPO <= 24 hours and RTO <= 4 hours for pilot, subject to infrastructure validation.

**Verify** backup integrity and full per-tenant restore drill.

### NFR-OPS-005

**P0** Deploy distinct dev/staging/production environments; synthetic test data only outside production; CI pipeline validates lint/types, migrations, tests and build.

**Verify** release passes pipeline and staging rehearsal.

### NFR-OPS-006

**P0** Use containerized deployment on managed VPS/Coolify or approved existing host, TLS and domain mapping per tenant; health/readiness endpoints, resource limits, restart strategy and controlled rollout.

**Verify** tenant route and certificate match intended hostname.

### NFR-OPS-007

**P0** Version-controlled migrations; backup before risky change, validate integrity, document rollback and forward fix.

**Verify** simulated release failure restores service without orphaned finance transactions.

### NFR-OPS-008

**P0** Use correlation logs, error reporting, privacy-safe diagnostics, alert ownership and runbooks for outage, DB saturation, stuck jobs, payment discrepancy and storage failure.

**Verify** one test incident escalates correctly.

### NFR-OPS-009

**P0** Degrade safely during network/provider failure; show retryable status and avoid duplicate submissions. Offline transactional posting is excluded until conflict and idempotency design approved.

**Verify** dropped response followed by retry returns one transaction.

### NFR-OPS-010

**P1** Scale by workload measurement, not arbitrary replicas; job coordination prevents duplicated schedules across instances.

**Verify** multi-instance test preserves unique commands and jobs.


## §26 Migration, testing, release and acceptance

### NFR-QA-001

**P0** Migration dry-run validates required fields, duplicates, bed overlap, orphan links, closed periods and monetary totals; rejected rows require resolution, not silent coercion.

**Verify** reconciliation signed before production cutover.

### NFR-QA-002

**P0** Unit tests cover fee/proration, date boundaries, state machines, money rounding, deposit settlement, GL, stock units, access rules and policy changes. Integration tests use real test PostgreSQL transactions.

**Verify** test suite passes with negative/boundary cases.

### NFR-QA-003

**P0** End-to-end tests cover every UC in section 20, role-scoped navigation, tenant isolation, receipts, exports, mobile usability, and error/retry behavior.

**Verify** test evidence identifies requirement IDs and result.

### NFR-QA-004

**P0** Concurrency tests cover overlapping beds, numbering, duplicate billing, split payment, refund/deposit, stock issues, and job retries.

**Verify** no duplicate records or violated invariant after competing requests.

### NFR-QA-005

**P0** Reconcile sample invoice/payment/deposit/expense/procurement flows to journal, trial balance, AR/AP and stock (if enabled); expected balances computed independently.

**Verify** exact equality except approved documented rounding.

### NFR-QA-006

**P0** Perform security, accessibility, load, backup/restore and migration rollback checks; log bugs with severity, owner and retest.

**Verify** no open critical defects, unresolved unauthorized access or unreconciled financial totals.

### NFR-QA-007

**P0** Production release requires owner approval, finance/accounting sign-off for enabled finance rules, tested backups, user training, admin procedure, environment checklist and support contacts.

**Verify** signed UAT and go-live checklist.

### NFR-QA-008

**P1** Post-release monitoring and pilot feedback: verify daily operational and financial control totals, review incidents, sample reports, track user feedback and prioritize fixes.

**Verify** pilot closure report and updated SRS.
