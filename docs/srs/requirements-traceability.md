# Requirements traceability

[AAYATRA SRS 1.0](../../AAYATRA_Hostel_Management_System_SRS_v1.0.docx), proposed on 28 December 2026. Approval pending.

Each row links to its exact requirement and acceptance criterion. The [machine-readable catalogue](requirements.json) also records technical dependencies, related entity and code paths, test references, evidence and approval status. Paths point to inspection or regression surfaces. They can represent partial or adjacent implementation and do not imply that the entire requirement works. Empty paths mean no matching surface was identified. Limited test observations appear under partialEvidence. The acceptanceEvidence field is reserved for whole-requirement results. Only confirmed HTTP resources appear under apiEndpoints. Server action modules are listed separately.

AUDITED identifies assessed scope with open work. IN_PROGRESS identifies active partial delivery. BLOCKED identifies an external dependency for that requirement. Decisions in the [register](../implementation/decision-register.md) are pending. An associated decision can limit production use without preventing independent engineering. No deferrals or exclusions have approval. Phase letters identify planned delivery order. P0 applies before the module launches, P1 to controlled expansion and P2 to optional scope.

| Priority | Total | Audited | In progress | Blocked | Implemented incl. verified | Verified |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| P0 | 153 | 111 | 41 | 1 | 0 | 0 |
| P1 | 56 | 50 | 1 | 5 | 0 | 0 |
| P2 | 1 | 1 | 0 | 0 | 0 | 0 |
| Total | 210 | 162 | 42 | 6 | 0 | 0 |

## §2 Product boundary and stakeholders

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-SCP-001](requirements-catalog.md#fr-scp-001) | P0 | A | AUDITED | Prove entitlement switching and remove hotel defaults | — |
| [FR-SCP-002](requirements-catalog.md#fr-scp-002) | P0 | A | AUDITED | Snapshot prospective hostel policies | D05 |
| [FR-SCP-003](requirements-catalog.md#fr-scp-003) | P1 | A | AUDITED | Separate branded portal sessions | D27 |

## §3 Organizational structure, tenancy and setup

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-ORG-001](requirements-catalog.md#fr-org-001) | P0 | A | AUDITED | Model optional blocks and verify parent uniqueness | — |
| [FR-ORG-002](requirements-catalog.md#fr-org-002) | P0 | A | AUDITED | Render current property identity on documents | — |
| [FR-ORG-003](requirements-catalog.md#fr-org-003) | P0 | A | AUDITED | Check eligibility overrides with recorded reasons | — |
| [FR-ORG-004](requirements-catalog.md#fr-org-004) | P0 | A | AUDITED | Prove archive safety and historical denominator | — |
| [FR-ORG-005](requirements-catalog.md#fr-org-005) | P0 | A | IN_PROGRESS | Demonstrate deployment and property isolation across all surfaces | D01 |
| [FR-ORG-006](requirements-catalog.md#fr-org-006) | P0 | A | AUDITED | Grant multiple hostels per actor and filter aggregates | D01, D32 |
| [FR-ORG-007](requirements-catalog.md#fr-org-007) | P1 | A | AUDITED | Automate readiness and onboarding | D01, D02 |
| [FR-ORG-008](requirements-catalog.md#fr-org-008) | P1 | A | AUDITED | Reconcile structural import reruns | — |
| [FR-ORG-009](requirements-catalog.md#fr-org-009) | P0 | A | IN_PROGRESS | Extend versioned history to organization profile fields | — |

## §4 Identity, authentication and authorization

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-IAM-001](requirements-catalog.md#fr-iam-001) | P0 | A | IN_PROGRESS | Add optional phone login and a self-service reset channel (admin-issued single-use reset works) | — |
| [FR-IAM-002](requirements-catalog.md#fr-iam-002) | P0 | A | IN_PROGRESS | Check every direct command and scoped object | D30 |
| [FR-IAM-003](requirements-catalog.md#fr-iam-003) | P0 | A | IN_PROGRESS | Add remaining SRS permissions (journal.post, period.close) with their modules | D30 |
| [FR-IAM-004](requirements-catalog.md#fr-iam-004) | P0 | A | IN_PROGRESS | Extend independent approval beyond refunds and payment reversal | D10, D11 |
| [FR-IAM-005](requirements-catalog.md#fr-iam-005) | P0 | A | IN_PROGRESS | Audit remaining report exports and sensitive document reads | — |
| [FR-IAM-006](requirements-catalog.md#fr-iam-006) | P1 | A | AUDITED | Enroll privileged MFA and recovery | D30 |
| [FR-IAM-007](requirements-catalog.md#fr-iam-007) | P0 | E | AUDITED | Authorize and revoke verified resident relationships | D16, D26 |
| [FR-IAM-008](requirements-catalog.md#fr-iam-008) | P0 | A | IN_PROGRESS | Email invitation delivery needs an approved channel (D23); admin-issued onboarding works | D30 |
| [FR-IAM-009](requirements-catalog.md#fr-iam-009) | P1 | E | BLOCKED | Approve and expire audited support sessions. D30, no approved customer support mandate | D30 |

## §5 Inquiry, admission and resident master

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-RES-001](requirements-catalog.md#fr-res-001) | P0 | B | IN_PROGRESS | Complete browser acceptance of conversion and admission retry without duplicate resident creation | D27 |
| [FR-RES-002](requirements-catalog.md#fr-res-002) | P0 | B | AUDITED | Resume a draft after failed confirmation | D15 |
| [FR-RES-003](requirements-catalog.md#fr-res-003) | P0 | B | AUDITED | Apply configurable required fields | D15 |
| [FR-RES-004](requirements-catalog.md#fr-res-004) | P0 | B | AUDITED | Confirm international enrollment and tenant document types | D15 |
| [FR-RES-005](requirements-catalog.md#fr-res-005) | P0 | B | AUDITED | Review multiple guardians and health data restrictions | D16 |
| [FR-RES-006](requirements-catalog.md#fr-res-006) | P0 | B | AUDITED | Scan, version and authorize document retrieval | D17 |
| [FR-RES-007](requirements-catalog.md#fr-res-007) | P0 | B | IN_PROGRESS | Add reviewed merging of two existing resident records | — |
| [FR-RES-008](requirements-catalog.md#fr-res-008) | P0 | B | IN_PROGRESS | Add draft, temporarily absent and archived states, and readmission from the profile | — |
| [FR-RES-009](requirements-catalog.md#fr-res-009) | P1 | B | AUDITED | Version signed policy acknowledgments | D15 |
| [FR-RES-010](requirements-catalog.md#fr-res-010) | P1 | B | AUDITED | Test import error privacy and retention | D17 |

## §6 Room, bed, reservation and residential stay

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-STY-001](requirements-catalog.md#fr-sty-001) | P0 | B | IN_PROGRESS | Test interval exclusions including reservations and blocks | D34 |
| [FR-STY-002](requirements-catalog.md#fr-sty-002) | P0 | B | AUDITED | Version stay pricing and distinguish planned occupancy | — |
| [FR-STY-003](requirements-catalog.md#fr-sty-003) | P0 | B | AUDITED | Search dates, eligibility and service filters together | — |
| [FR-STY-004](requirements-catalog.md#fr-sty-004) | P0 | B | AUDITED | Expire holds with durable cancellation reasons | D07, D34 |
| [FR-STY-005](requirements-catalog.md#fr-sty-005) | P0 | B | AUDITED | Prove document, policy and check-in event atomicity | D15, D34 |
| [FR-STY-006](requirements-catalog.md#fr-sty-006) | P0 | B | IN_PROGRESS | Verify intraday precision and explicit billing delta after date-based handoff | D06 |
| [FR-STY-007](requirements-catalog.md#fr-sty-007) | P1 | E | AUDITED | Require dual scope, consent and liability continuity | D32 |
| [FR-STY-008](requirements-catalog.md#fr-sty-008) | P0 | B | AUDITED | Validate extensions against future reservations | — |
| [FR-STY-009](requirements-catalog.md#fr-sty-009) | P0 | B | AUDITED | Complete key, asset, deposit and cleaning review | D34 |
| [FR-STY-010](requirements-catalog.md#fr-sty-010) | P0 | B | AUDITED | Test emergency blocks and active stay escalation | — |

## §7 Leave, attendance and security desk

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-ATT-001](requirements-catalog.md#fr-att-001) | P0 | B | AUDITED | Define roll call sessions and cutoffs | D18 |
| [FR-ATT-002](requirements-catalog.md#fr-att-002) | P0 | B | IN_PROGRESS | Reconcile batch event uniqueness with configured hostel sessions and full correction history | D18 |
| [FR-ATT-003](requirements-catalog.md#fr-att-003) | P0 | B | AUDITED | Separate active out-passes from roll calls | D18 |
| [FR-ATT-004](requirements-catalog.md#fr-att-004) | P0 | B | IN_PROGRESS | Test all overlapping and overdue leave paths | D18 |
| [FR-ATT-005](requirements-catalog.md#fr-att-005) | P0 | B | AUDITED | Assign and close operational exceptions | D18 |
| [FR-ATT-006](requirements-catalog.md#fr-att-006) | P1 | B | AUDITED | Queue authorized notices once | D16 |
| [FR-ATT-007](requirements-catalog.md#fr-att-007) | P0 | B | IN_PROGRESS | Test verified pass entry, duplicate warning and exit | D19 |
| [FR-ATT-008](requirements-catalog.md#fr-att-008) | P0 | B | IN_PROGRESS | Prove minimum disclosure across direct desk URLs | D19 |
| [FR-ATT-009](requirements-catalog.md#fr-att-009) | P1 | B | AUDITED | Restrict incident response and escalation history | D20 |
| [FR-ATT-010](requirements-catalog.md#fr-att-010) | P1 | B | AUDITED | Provide revocable opaque scan identifiers | — |

## §8 Fees, pricing, invoices and receivables

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-BIL-001](requirements-catalog.md#fr-bil-001) | P0 | C | AUDITED | Snapshot effective fee components | D05, D07 |
| [FR-BIL-002](requirements-catalog.md#fr-bil-002) | P0 | C | AUDITED | Approve boundaries, anchors and rounding, then test mid-cycle | D05, D06 |
| [FR-BIL-003](requirements-catalog.md#fr-bil-003) | P0 | C | AUDITED | Enforce component-cycle uniqueness under retries | D05 |
| [FR-BIL-004](requirements-catalog.md#fr-bil-004) | P0 | C | IN_PROGRESS | Prove immutable issuance and numbering under contention | D14, D31 |
| [FR-BIL-005](requirements-catalog.md#fr-bil-005) | P0 | C | IN_PROGRESS | Reconcile allocations and credits to historical balance | — |
| [FR-BIL-006](requirements-catalog.md#fr-bil-006) | P0 | C | AUDITED | Prevent unapproved discounts and waivers | D09, D10 |
| [FR-BIL-007](requirements-catalog.md#fr-bil-007) | P0 | C | IN_PROGRESS | Link adjustments to immutable source and journal | D09 |
| [FR-BIL-008](requirements-catalog.md#fr-bil-008) | P0 | C | AUDITED | Rebuild historic aging and follow-up state | — |
| [FR-BIL-009](requirements-catalog.md#fr-bil-009) | P1 | C | AUDITED | Implement durable leased cycle jobs | — |
| [FR-BIL-010](requirements-catalog.md#fr-bil-010) | P0 | C | AUDITED | Print persisted documents with approved identifiers | D14, D25 |

## §9 Payments, deposits, refunds and checkout settlement

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-PAY-001](requirements-catalog.md#fr-pay-001) | P0 | C | AUDITED | Validate evidence by tender and business day | D22 |
| [FR-PAY-002](requirements-catalog.md#fr-pay-002) | P0 | C | AUDITED | Reconcile split tenders and advances | — |
| [FR-PAY-003](requirements-catalog.md#fr-pay-003) | P0 | C | AUDITED | Print copy-marked receipts without side effects | D25, D31 |
| [FR-PAY-004](requirements-catalog.md#fr-pay-004) | P0 | C | AUDITED | Separate deposit liability from revenue and GL | D07 |
| [FR-PAY-005](requirements-catalog.md#fr-pay-005) | P0 | C | AUDITED | Link approval and evidence to deposit applications | D08 |
| [FR-PAY-006](requirements-catalog.md#fr-pay-006) | P0 | C | IN_PROGRESS | Complete approval and liability reconciliation for remaining refund types | D08, D11 |
| [FR-PAY-007](requirements-catalog.md#fr-pay-007) | P0 | C | AUDITED | Tie approved checkout lines to receivables and deposits | D06, D08 |
| [FR-PAY-008](requirements-catalog.md#fr-pay-008) | P0 | C | AUDITED | Apply advance liabilities exactly once | — |
| [FR-PAY-009](requirements-catalog.md#fr-pay-009) | P1 | E | BLOCKED | Obtain approved provider and reconcile authenticated callbacks. D22, no contracted gateway or signed event fixtures | D22 |
| [FR-PAY-010](requirements-catalog.md#fr-pay-010) | P0 | C | IN_PROGRESS | Test metadata corrections separate from replacement payments | — |

## §10 Accounting, cash controls and reconciliation

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-ACC-001](requirements-catalog.md#fr-acc-001) | P0 | C | IN_PROGRESS | Approve account catalogue and mappings | D12 |
| [FR-ACC-002](requirements-catalog.md#fr-acc-002) | P0 | C | IN_PROGRESS | Extend balanced, unique invoice-only posting to every approved source and prove end-to-end posting | D12 |
| [FR-ACC-003](requirements-catalog.md#fr-acc-003) | P0 | C | IN_PROGRESS | Reconcile AR, deposits and receipts to postings | D12 |
| [FR-ACC-004](requirements-catalog.md#fr-acc-004) | P0 | C | AUDITED | Reconcile purchases and AP without duplicate expense | D12 |
| [FR-ACC-005](requirements-catalog.md#fr-acc-005) | P0 | C | IN_PROGRESS | Reconcile statements and subledgers by date | D12 |
| [FR-ACC-006](requirements-catalog.md#fr-acc-006) | P0 | C | AUDITED | Close and approve drawer variances | D11 |
| [FR-ACC-007](requirements-catalog.md#fr-acc-007) | P0 | C | AUDITED | Prevent duplicate clearing matches | — |
| [FR-ACC-008](requirements-catalog.md#fr-acc-008) | P0 | C | AUDITED | Block closed-period posting across every source | D13 |
| [FR-ACC-009](requirements-catalog.md#fr-acc-009) | P1 | C | AUDITED | Restrict and reverse approved manual entries | D11 |
| [FR-ACC-010](requirements-catalog.md#fr-acc-010) | P1 | C | AUDITED | Scope consolidated budget comparisons | D32 |

## §11 Supplier, procurement and expense management

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-PUR-001](requirements-catalog.md#fr-pur-001) | P0 | C | AUDITED | Validate vendor archive and payment terms | — |
| [FR-PUR-002](requirements-catalog.md#fr-pur-002) | P0 | C | AUDITED | Enforce vendor bill uniqueness and evidence | D14 |
| [FR-PUR-003](requirements-catalog.md#fr-pur-003) | P0 | D | AUDITED | Unify goods receipt and accounting source | D33 |
| [FR-PUR-004](requirements-catalog.md#fr-pur-004) | P1 | D | AUDITED | Match partial receipts to authorized tolerance | D33 |
| [FR-PUR-005](requirements-catalog.md#fr-pur-005) | P1 | D | AUDITED | Link returns to quantity, payable and inventory | D33 |
| [FR-PUR-006](requirements-catalog.md#fr-pur-006) | P0 | C | AUDITED | Apply configurable evidence thresholds | — |
| [FR-PUR-007](requirements-catalog.md#fr-pur-007) | P0 | C | AUDITED | Reconcile supplier allocations and aging | — |
| [FR-PUR-008](requirements-catalog.md#fr-pur-008) | P1 | D | AUDITED | Export reconciled supplier balances | — |
| [FR-PUR-009](requirements-catalog.md#fr-pur-009) | P1 | D | AUDITED | Reject requester self-approval across categories | D11 |

## §12 Mess, meal plans and consumption

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-MES-001](requirements-catalog.md#fr-mes-001) | P0 | D | AUDITED | Version custom meal schedules and inclusion | D05, D35 |
| [FR-MES-002](requirements-catalog.md#fr-mes-002) | P0 | D | AUDITED | Separate eligible, served, skipped and guest counts | D18, D35 |
| [FR-MES-003](requirements-catalog.md#fr-mes-003) | P0 | D | AUDITED | Enforce unique service facts and correction trail | — |
| [FR-MES-004](requirements-catalog.md#fr-mes-004) | P1 | D | AUDITED | Limit dietary projections by role | — |
| [FR-MES-005](requirements-catalog.md#fr-mes-005) | P0 | D | AUDITED | Generate idempotent extra charges | D35 |
| [FR-MES-006](requirements-catalog.md#fr-mes-006) | P1 | D | AUDITED | Apply opted-out dates and leave credits | D35 |
| [FR-MES-007](requirements-catalog.md#fr-mes-007) | P1 | D | AUDITED | Separate planned recipes from posted depletion | — |
| [FR-MES-008](requirements-catalog.md#fr-mes-008) | P0 | D | AUDITED | Reconcile waste to stock and assigned staff | D35 |
| [FR-MES-009](requirements-catalog.md#fr-mes-009) | P1 | D | AUDITED | Validate cost method at zero servings | — |
| [FR-MES-010](requirements-catalog.md#fr-mes-010) | P2 | E | AUDITED | Authorize resident feedback and cutoffs | D26 |

## §13 Inventory, stock and fixed assets

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-INV-001](requirements-catalog.md#fr-inv-001) | P0 | D | AUDITED | Apply exact base-unit conversion | — |
| [FR-INV-002](requirements-catalog.md#fr-inv-002) | P0 | D | AUDITED | Implement paired location transfers | — |
| [FR-INV-003](requirements-catalog.md#fr-inv-003) | P0 | D | IN_PROGRESS | Reconstruct immutable quantity and cost history | — |
| [FR-INV-004](requirements-catalog.md#fr-inv-004) | P0 | D | IN_PROGRESS | Verify concurrent issues and every stock writer | — |
| [FR-INV-005](requirements-catalog.md#fr-inv-005) | P1 | D | AUDITED | Approve valuation and reconcile control accounts | D12, D33 |
| [FR-INV-006](requirements-catalog.md#fr-inv-006) | P0 | D | AUDITED | Reject stale counts and approve variances | D33 |
| [FR-INV-007](requirements-catalog.md#fr-inv-007) | P1 | D | AUDITED | Restrict expired lots by purpose | — |
| [FR-INV-008](requirements-catalog.md#fr-inv-008) | P0 | D | AUDITED | Test disposal, issue, return and stay inspection history | — |
| [FR-INV-009](requirements-catalog.md#fr-inv-009) | P1 | D | AUDITED | Record signed evidence and approved charge links | D33 |
| [FR-INV-010](requirements-catalog.md#fr-inv-010) | P1 | D | AUDITED | Scope expiry and reorder recommendations | — |

## §14 Maintenance, housekeeping and facilities

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-MNT-001](requirements-catalog.md#fr-mnt-001) | P0 | D | AUDITED | Restrict ticket content and requester views | — |
| [FR-MNT-002](requirements-catalog.md#fr-mnt-002) | P0 | D | AUDITED | Require reasons and verify all transitions | — |
| [FR-MNT-003](requirements-catalog.md#fr-mnt-003) | P0 | D | AUDITED | Limit technician views and track work inputs | — |
| [FR-MNT-004](requirements-catalog.md#fr-mnt-004) | P0 | D | AUDITED | Link effective blocks and manager alerts | D34 |
| [FR-MNT-005](requirements-catalog.md#fr-mnt-005) | P0 | D | AUDITED | Test required cleaning sign-off before assignment | D34 |
| [FR-MNT-006](requirements-catalog.md#fr-mnt-006) | P1 | D | AUDITED | Deduplicate scheduled inspections | — |
| [FR-MNT-007](requirements-catalog.md#fr-mnt-007) | P1 | D | AUDITED | Separate disputes, assessment and approved charges | D08 |
| [FR-MNT-008](requirements-catalog.md#fr-mnt-008) | P1 | D | AUDITED | Define SLA exclusions and reopening rates | — |
| [FR-MNT-009](requirements-catalog.md#fr-mnt-009) | P1 | D | AUDITED | Escalate failed facility checklists | — |

## §15 Staff, shifts and payroll

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-HRM-001](requirements-catalog.md#fr-hrm-001) | P0 | D | AUDITED | Verify emergency contact purpose and hostel linkage | — |
| [FR-HRM-002](requirements-catalog.md#fr-hrm-002) | P0 | D | AUDITED | Detect incompatible shifts and overtime approvals | D21 |
| [FR-HRM-003](requirements-catalog.md#fr-hrm-003) | P1 | D | AUDITED | Reconcile approved leave with roster | D21 |
| [FR-HRM-004](requirements-catalog.md#fr-hrm-004) | P1 | E | AUDITED | Version pay structures and formulas | D14, D21 |
| [FR-HRM-005](requirements-catalog.md#fr-hrm-005) | P1 | E | AUDITED | Test concurrent payroll payment and source controls | D21 |
| [FR-HRM-006](requirements-catalog.md#fr-hrm-006) | P1 | E | AUDITED | Bound staff advance recovery | D21 |
| [FR-HRM-007](requirements-catalog.md#fr-hrm-007) | P1 | E | AUDITED | Post and reverse authorized salary journals | D12, D21 |
| [FR-HRM-008](requirements-catalog.md#fr-hrm-008) | P1 | E | AUDITED | Prove salary confidentiality and payslip access | D21 |
| [FR-HRM-009](requirements-catalog.md#fr-hrm-009) | P0 | D | AUDITED | Reassign tasks, return assets and revoke sessions | — |

## §16 Dashboards, reports and analytics

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-RPT-001](requirements-catalog.md#fr-rpt-001) | P0 | B | AUDITED | Reconcile every scoped widget to source | D32 |
| [FR-RPT-002](requirements-catalog.md#fr-rpt-002) | P0 | C | AUDITED | Separate accrual, collections and deposit movements | — |
| [FR-RPT-003](requirements-catalog.md#fr-rpt-003) | P0 | B | AUDITED | Validate historical operational and incident registers | — |
| [FR-RPT-004](requirements-catalog.md#fr-rpt-004) | P0 | C | AUDITED | Tie financial statements to source and trial balance | — |
| [FR-RPT-005](requirements-catalog.md#fr-rpt-005) | P1 | C | AUDITED | Prove restricted accounting reports and inventory valuation | D14 |
| [FR-RPT-006](requirements-catalog.md#fr-rpt-006) | P1 | D | AUDITED | Link meal and stock variances to sources | — |
| [FR-RPT-007](requirements-catalog.md#fr-rpt-007) | P1 | D | AUDITED | Restrict workforce and maintenance metrics | — |
| [FR-RPT-008](requirements-catalog.md#fr-rpt-008) | P0 | B | AUDITED | Match UI and export time boundaries and N/A | D32 |
| [FR-RPT-009](requirements-catalog.md#fr-rpt-009) | P0 | B | AUDITED | Authorize snapshots and sanitize spreadsheet cells | — |
| [FR-RPT-010](requirements-catalog.md#fr-rpt-010) | P1 | E | AUDITED | Revalidate saved audiences before scheduled delivery | — |

## §17 Resident/guardian portal, public website and communication

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-PRT-001](requirements-catalog.md#fr-prt-001) | P1 | E | AUDITED | Enforce resident ownership on all projections | D26 |
| [FR-PRT-002](requirements-catalog.md#fr-prt-002) | P1 | E | AUDITED | Revoke guardian access immediately | D16, D26 |
| [FR-PRT-003](requirements-catalog.md#fr-prt-003) | P1 | E | AUDITED | Keep self-service requests pending until decision | D26 |
| [FR-PRT-004](requirements-catalog.md#fr-prt-004) | P1 | E | AUDITED | Approve public rates, house rules and privacy content | D27 |
| [FR-PRT-005](requirements-catalog.md#fr-prt-005) | P1 | B | IN_PROGRESS | Exercise spam controls, consent and conversion | D27 |
| [FR-PRT-006](requirements-catalog.md#fr-prt-006) | P1 | E | AUDITED | Preview and publish tenant-scoped content | D27 |
| [FR-PRT-007](requirements-catalog.md#fr-prt-007) | P0 | B | AUDITED | Create durable minimal notifications and authorized links | D20 |
| [FR-PRT-008](requirements-catalog.md#fr-prt-008) | P1 | E | BLOCKED | Approve vendors and enforce suppression and retries. D23, no approved external channel or consent templates | D20, D23 |
| [FR-PRT-009](requirements-catalog.md#fr-prt-009) | P1 | E | AUDITED | Enforce announcement audience and acknowledgment | — |
| [FR-PRT-010](requirements-catalog.md#fr-prt-010) | P1 | E | BLOCKED | Record provider-confirmed delivery states. D23, provider acknowledgment contract missing | D23 |

## §18 Administration, configuration and localization

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-CFG-001](requirements-catalog.md#fr-cfg-001) | P0 | A | IN_PROGRESS | Add future-dated settings and remaining policy groups | D19 |
| [FR-CFG-002](requirements-catalog.md#fr-cfg-002) | P0 | A | AUDITED | Verify local business dates and exact display end to end | — |
| [FR-CFG-003](requirements-catalog.md#fr-cfg-003) | P0 | A | AUDITED | Validate Gregorian boundaries and gate optional BS conversion | D24 |
| [FR-CFG-004](requirements-catalog.md#fr-cfg-004) | P0 | A | AUDITED | Verify foreign and Nepal addresses | — |
| [FR-CFG-005](requirements-catalog.md#fr-cfg-005) | P0 | A | AUDITED | Round-trip Unicode through exports and print | — |
| [FR-CFG-006](requirements-catalog.md#fr-cfg-006) | P0 | A | AUDITED | Exercise initial and concurrent sequence allocation | D31 |
| [FR-CFG-007](requirements-catalog.md#fr-cfg-007) | P0 | A | AUDITED | Preserve historical prefixes and period boundaries | D13, D31 |
| [FR-CFG-008](requirements-catalog.md#fr-cfg-008) | P1 | A | AUDITED | Enforce entitlement history on direct commands | D30 |
| [FR-CFG-009](requirements-catalog.md#fr-cfg-009) | P0 | A | AUDITED | Authorize retention, import and destructive operations | D17 |

## §19 System navigation and user experience

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-UX-001](requirements-catalog.md#fr-ux-001) | P0 | A | AUDITED | Recheck 360px and contrast on all current workflows | — |
| [FR-UX-002](requirements-catalog.md#fr-ux-002) | P0 | A | AUDITED | Prove context changes clear prior data | — |
| [FR-UX-003](requirements-catalog.md#fr-ux-003) | P0 | A | AUDITED | Test preserved drafts, focus and server field errors | — |
| [FR-UX-004](requirements-catalog.md#fr-ux-004) | P0 | A | AUDITED | Bound large lists on the server and persist filters | — |
| [FR-UX-005](requirements-catalog.md#fr-ux-005) | P0 | A | AUDITED | Compare confirmations with committed financial data | — |
| [FR-UX-006](requirements-catalog.md#fr-ux-006) | P0 | A | AUDITED | Check non-color states and reversal effects | — |
| [FR-UX-007](requirements-catalog.md#fr-ux-007) | P0 | A | AUDITED | Test keyboard-only admission and payment | — |
| [FR-UX-008](requirements-catalog.md#fr-ux-008) | P0 | A | AUDITED | Verify A4 and approved copy formats | D25 |
| [FR-UX-009](requirements-catalog.md#fr-ux-009) | P1 | A | AUDITED | Indicate freshness and role-specific failure states | — |

## §21 Data architecture and logical entity model

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-DAT-001](requirements-catalog.md#fr-dat-001) | P0 | A | IN_PROGRESS | Test every new constraint and transition | — |
| [FR-DAT-002](requirements-catalog.md#fr-dat-002) | P0 | A | AUDITED | Persist rounding version and reconcile totals | — |
| [FR-DAT-003](requirements-catalog.md#fr-dat-003) | P0 | A | IN_PROGRESS | Retain actor, version, source and immutable history | — |

## §22 State machines and transaction rules

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-TXN-001](requirements-catalog.md#fr-txn-001) | P0 | A | AUDITED | Induce mid-command failures in every posting path | — |
| [FR-TXN-002](requirements-catalog.md#fr-txn-002) | P0 | A | IN_PROGRESS | Extend canonical replay to all retriable commands and jobs | — |
| [FR-TXN-003](requirements-catalog.md#fr-txn-003) | P0 | A | IN_PROGRESS | Race each allocation and balance writer | — |
| [FR-TXN-004](requirements-catalog.md#fr-txn-004) | P0 | E | AUDITED | Recover durable outbox and inbox after provider outage | D23 |
| [FR-TXN-005](requirements-catalog.md#fr-txn-005) | P0 | A | AUDITED | Preserve prior-date reports after reversal | D13 |

## §23 Interfaces, application architecture and API contracts

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [FR-API-001](requirements-catalog.md#fr-api-001) | P0 | A | AUDITED | Version schemas and test safe field errors | — |
| [FR-API-002](requirements-catalog.md#fr-api-002) | P0 | A | AUDITED | Document stable resource and action mapping | — |
| [FR-API-003](requirements-catalog.md#fr-api-003) | P0 | A | AUDITED | Exercise direct denials and explicit reversal contracts | — |
| [FR-API-004](requirements-catalog.md#fr-api-004) | P0 | A | AUDITED | Enforce server bounds and snapshot exports | — |
| [FR-API-005](requirements-catalog.md#fr-api-005) | P0 | A | AUDITED | Propagate request IDs and machine codes | — |
| [FR-API-006](requirements-catalog.md#fr-api-006) | P0 | A | AUDITED | Return committed totals and replay responses | — |
| [FR-API-007](requirements-catalog.md#fr-api-007) | P1 | E | AUDITED | Validate approved adapter timeouts and reconciliation | D22, D23 |
| [FR-API-008](requirements-catalog.md#fr-api-008) | P0 | A | IN_PROGRESS | Add financial fixtures to the upgrade check | — |

## §24 Security, privacy, audit and accessibility

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [NFR-SEC-001](requirements-catalog.md#nfr-sec-001) | P0 | A | AUDITED | Test transport, CSRF, uploads and escaping | — |
| [NFR-SEC-002](requirements-catalog.md#nfr-sec-002) | P0 | A | AUDITED | Review least privilege, rotation and secret handling | — |
| [NFR-SEC-003](requirements-catalog.md#nfr-sec-003) | P0 | A | IN_PROGRESS | Test sibling scope across APIs, jobs, files and totals | D01 |
| [NFR-SEC-004](requirements-catalog.md#nfr-sec-004) | P0 | A | AUDITED | Verify encrypted backup custody, scanning and expiring access | D03, D04 |
| [NFR-SEC-005](requirements-catalog.md#nfr-sec-005) | P0 | A | AUDITED | Approve privacy, minor access, retention and erasure | D03, D16, D17 |
| [NFR-SEC-006](requirements-catalog.md#nfr-sec-006) | P0 | A | AUDITED | Correlate sensitive reads, approvals and redacted audit | — |
| [NFR-SEC-007](requirements-catalog.md#nfr-sec-007) | P0 | B | IN_PROGRESS | Prove bounded sign-in and inquiry attempts | — |
| [NFR-SEC-008](requirements-catalog.md#nfr-sec-008) | P0 | A | AUDITED | Rehearse approved incident response | — |
| [NFR-SEC-009](requirements-catalog.md#nfr-sec-009) | P1 | A | AUDITED | Record independent review and finding closure | — |
| [NFR-SEC-010](requirements-catalog.md#nfr-sec-010) | P0 | A | AUDITED | Test zoom, assistive technology and reduced motion | — |

## §25 Performance, reliability, deployment and operations

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [NFR-OPS-001](requirements-catalog.md#nfr-ops-001) | P0 | A | AUDITED | Measure representative p95, p99 and failures | D28 |
| [NFR-OPS-002](requirements-catalog.md#nfr-ops-002) | P0 | A | AUDITED | Profile filtered queries and worker load | D28 |
| [NFR-OPS-003](requirements-catalog.md#nfr-ops-003) | P0 | A | AUDITED | Demonstrate monitoring and alert ownership | D28 |
| [NFR-OPS-004](requirements-catalog.md#nfr-ops-004) | P0 | A | AUDITED | Restore database and private files under approved custody | D03, D04, D28 |
| [NFR-OPS-005](requirements-catalog.md#nfr-ops-005) | P0 | A | IN_PROGRESS | Run the CI workflow on GitHub and rehearse on staging | D02 |
| [NFR-OPS-006](requirements-catalog.md#nfr-ops-006) | P0 | A | IN_PROGRESS | Verify routing, TLS, container limits and probes | D02 |
| [NFR-OPS-007](requirements-catalog.md#nfr-ops-007) | P0 | A | IN_PROGRESS | Recover safely from a failed release | D04 |
| [NFR-OPS-008](requirements-catalog.md#nfr-ops-008) | P0 | A | AUDITED | Exercise escalation with privacy-safe diagnostics | D28 |
| [NFR-OPS-009](requirements-catalog.md#nfr-ops-009) | P0 | A | AUDITED | Retry dropped responses without duplicate events | — |
| [NFR-OPS-010](requirements-catalog.md#nfr-ops-010) | P1 | A | AUDITED | Prove unique schedules across instances | D28 |

## §26 Migration, testing, release and acceptance

| Requirement | Priority | Phase | Status | Open acceptance work | Decisions |
| --- | --- | --- | --- | --- | --- |
| [NFR-QA-001](requirements-catalog.md#nfr-qa-001) | P0 | A | AUDITED | Rehearse imports and obtain signed control totals | D29 |
| [NFR-QA-002](requirements-catalog.md#nfr-qa-002) | P0 | A | AUDITED | Extend negative, boundary and financial unit coverage | — |
| [NFR-QA-003](requirements-catalog.md#nfr-qa-003) | P0 | A | AUDITED | Execute all seven use cases and failure branches | D29 |
| [NFR-QA-004](requirements-catalog.md#nfr-qa-004) | P0 | A | IN_PROGRESS | Race billing, allocation, refunds, deposits, stock and jobs | — |
| [NFR-QA-005](requirements-catalog.md#nfr-qa-005) | P0 | A | IN_PROGRESS | Independently tie all financial and stock subledgers to control accounts | D29 |
| [NFR-QA-006](requirements-catalog.md#nfr-qa-006) | P0 | A | AUDITED | Record release checks, owners, severity and retests | D29 |
| [NFR-QA-007](requirements-catalog.md#nfr-qa-007) | P0 | A | BLOCKED | Obtain training, finance and release sign-off. D29, signed UAT, finance acceptance and go-live authorization absent | D29 |
| [NFR-QA-008](requirements-catalog.md#nfr-qa-008) | P1 | A | BLOCKED | Capture pilot feedback and closure review. D29, requires an accepted pilot to observe | D29 |

## Evidence for partial work

These are selected observations from isolated PostgreSQL runs. No customer data or approved production rules were used. Full acceptance requires the complete verification statement and all applicable checks in the definition of done.

- [FR-ORG-005](requirements-catalog.md#fr-org-005) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — An authenticated inquiry request targeting the wrong hostel was refused. This does not establish system-wide isolation.
- [FR-IAM-002](requirements-catalog.md#fr-iam-002) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — The inquiry service denied an ungranted session and refused the wrong property.
- [FR-IAM-004](requirements-catalog.md#fr-iam-004) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — The requesting operator could not approve the refund or reverse their own payment.
- [FR-RES-001](requirements-catalog.md#fr-res-001) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — Rejected wrong scope, missing consent and stale edits. Concurrent conversion produced one resident link and four audit events. Admission linked the public inquiry to one resident.
- [FR-RES-007](requirements-catalog.md#fr-res-007) · 2026-12-29 · [verify-readmission.mts](../../tests/integration/verify-readmission.mts) — Matches on phone and on reformatted or Devanagari ID numbers were flagged. Unreviewed admission wrote nothing. The different-person decision was stored and rejected edits. Two simultaneous admissions of one person created one record.
- [FR-RES-008](requirements-catalog.md#fr-res-008) · 2026-12-29 · [verify-readmission.mts](../../tests/integration/verify-readmission.mts) — Checkout then readmission kept one resident ID and code, both stays and both invoices. A racing second readmission, a blocked resident and a date before checkout were refused.
- [FR-STY-001](requirements-catalog.md#fr-sty-001) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — The database rejected overlapping assignment intervals on both the bed and stay dimensions.
- [FR-STY-006](requirements-catalog.md#fr-sty-006) · 2026-12-29 · [verify-admission.mts](../../tests/integration/verify-admission.mts) — Transfer to a second bed retained one active assignment. Transfer into a full room failed.
- [FR-ATT-002](requirements-catalog.md#fr-att-002) · 2026-12-29 · [verify-attendance.mts](../../tests/integration/verify-attendance.mts) — Concurrent bulk submissions returned one batch. A different event type for the same batch failed.
- [FR-ATT-004](requirements-catalog.md#fr-att-004) · 2026-12-29 · [verify-attendance.mts](../../tests/integration/verify-attendance.mts) — Competing overlapping leave requests had one accepted result. Concurrent approval also had one winner.
- [FR-BIL-004](requirements-catalog.md#fr-bil-004) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — Concurrent issue produced one winner. Mutation of the issued number failed.
- [FR-BIL-005](requirements-catalog.md#fr-bil-005) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — A 100 invoice with 70 paid and 10 credited retained a balance of 20.
- [FR-BIL-007](requirements-catalog.md#fr-bil-007) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — A linked 10 credit reduced outstanding while preserving the paid amount.
- [FR-PAY-006](requirements-catalog.md#fr-pay-006) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — One of two concurrent 40 claims against a 50 advance succeeded. One disbursement left 10 available.
- [FR-PAY-010](requirements-catalog.md#fr-pay-010) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — A posted tender change failed. A separately approved reversal retained allocation evidence.
- [FR-ACC-001](requirements-catalog.md#fr-acc-001) · 2026-12-29 · [verify-journal.mts](../../tests/integration/verify-journal.mts) — The fixture had no usable posting rule at startup. A test-only receivable and revenue map allowed the narrow invoice case.
- [FR-ACC-002](requirements-catalog.md#fr-acc-002) · 2026-12-29 · [verify-journal.mts](../../tests/integration/verify-journal.mts) — A one-paisa imbalance rolled back. Concurrent replay returned one journal. Duplicate source and deletion attempts failed.
- [FR-ACC-003](requirements-catalog.md#fr-acc-003) · 2026-12-29 · [verify-journal.mts](../../tests/integration/verify-journal.mts) — A single eligible rent invoice posted NPR 100.01 to each side of a receivable and income pair. Collections and deposits remain outside this evidence.
- [FR-ACC-005](requirements-catalog.md#fr-acc-005) · 2026-12-29 · [verify-journal.mts](../../tests/integration/verify-journal.mts) — The preceding day was empty. The invoice day showed equal debit and credit totals of NPR 100.01 in the synthetic fixture.
- [FR-PRT-005](requirements-catalog.md#fr-prt-005) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — The public service ignored client-supplied owner and hostel, tagged website origin, suppressed the repeated lead and linked admission. Full browser evidence is separate.
- [FR-DAT-001](requirements-catalog.md#fr-dat-001) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — Assignment range constraints prevented conflicts by stay and bed.
- [FR-DAT-003](requirements-catalog.md#fr-dat-003) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — The inquiry history rejected deletion and had a versioned record for each successful change.
- [FR-TXN-002](requirements-catalog.md#fr-txn-002) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — A repeated payment key returned the same result. A changed amount under that key failed.
- [FR-TXN-003](requirements-catalog.md#fr-txn-003) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — Competing invoice issues, allocations and refund decisions produced a single accepted result per conflict.
- [NFR-SEC-003](requirements-catalog.md#nfr-sec-003) · 2026-12-29 · [verify-residential.mts](../../tests/integration/verify-residential.mts) — Client-supplied public ownership and an unauthorized staff hostel were tested on inquiry intake only.
- [NFR-QA-004](requirements-catalog.md#nfr-qa-004) · 2026-12-29 · [verify-finance.mts](../../tests/integration/verify-finance.mts) — Concurrent finance operations exercised issue, allocation, duplicate payment replay and refund contention.
- [NFR-QA-005](requirements-catalog.md#nfr-qa-005) · 2026-12-29 · [verify-journal.mts](../../tests/integration/verify-journal.mts) — An independently checked invoice fixture balanced at NPR 100.01. Complete AR, AP, deposits, cash and stock reconciliation remains open.
