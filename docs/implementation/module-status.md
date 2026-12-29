# Module status

Working tree assessment, 29 December 2026. This inventory separates code surfaces from open acceptance gates. The [matrix](../srs/requirements-traceability.md) records individual status and planned phases.

| Families | Work present or being integrated | Open gate |
| --- | --- | --- |
| FR-SCP, FR-ORG | Isolated deployment checks, organization settings and property structure with floors, rooms and beds | Approved entitlement history, optional building levels, onboarding, safe imports and multi-property grants |
| FR-IAM, NFR-SEC | Server sessions, Argon2, password changes, role permissions, login limits and audit | MFA, invitations, privileged access review, full ownership checks, privacy and incident exercises |
| FR-RES | Website and staff inquiry handling, owner and status changes, linkage, admission wizard, guardians, document review | Conversion recovery across admission, resumable drafts, duplicate review, retention and controlled readmission |
| FR-STY | Bed map, occupancy projections, allocation, transfer, checkout and protected assignment intervals | Future reservations and expiry, eligibility policy, precise transfers, inspection and settlement |
| FR-ATT | Attendance events, leave management and staff visitor work | Independent session-based roll calls, movement, minimum-disclosure desk, escalation and exceptions |
| FR-BIL | Drafts, issuance, credits, allocations, recurring billing and invoice controls | Versioned fee plans, component keys, durable runs, historic aging, copy controls and GL links |
| FR-PAY | Receipts, source-linked refunds, checker controls, concurrency and replay checks | Split tender, advance application, refundable deposit subledger, settlement and controlled provider integration |
| FR-ACC | Existing cash activity query and work on journal controls | Approved chart and complete source postings, ledgers, period close, drawer sessions and bank reconciliation |
| FR-PUR | Vendor, expense, purchase order and receipt workflows | AP allocations, linked returns, evidence thresholds, duplicate checks and matching |
| FR-MES | Plans, subscriptions, menu and meal counting | Service event identity, guest charges, leave credits, waste reconciliation and meal costing |
| FR-INV | Stock movements and balances, asset acquisition, assignment and damage | Locations, base units, counts, expiry, valuation, all-writer concurrency and evidence-backed handover |
| FR-MNT | Complaints, work tracking, cleaning and verification | Interval blocks, requester confidentiality, inspection schedules, facilities escalation and service metrics |
| FR-HRM | Separate staff and login records, shifts, attendance, leave and payroll | Overtime conflicts, salary versions, approved advance recovery, journal integration and task handoff |
| FR-RPT | Role-aware dashboard, reports, chart projections and historical assignment views | Reproducible metric definitions and balances, scoped exports, saved audience checks and accessible labels |
| FR-PRT | Public NKD pages, inquiry submission and console attention links | Tenant-controlled publication, consent-based portals, restricted announcements and confirmed external delivery |
| FR-CFG | Current settings, version capture, numbering, Nepal-oriented display and validation | Effective policy selection, historical snapshots, local cutoffs, reviewed identifiers and entitlement enforcement |
| FR-UX | Reusable tables, dialogs, keyboard controls, shared theme, charts and loading/error states | Current accessibility evidence, server pagination, print and complete review paths |
| FR-DAT, FR-TXN | PostgreSQL constraints, transactions, row locks, protected histories and selected request fingerprints | Idempotency across remaining commands, cross-service posting, complete reversal dating and durable integrations |
| FR-API | Server Actions, structured results, liveness and readiness HTTP probes | Versioned business contract inventory, request IDs, replay responses and bounded authorized reads |
| NFR-OPS, NFR-QA | Local PostgreSQL harness, migration tracking, test suites, production build and deployment work | Full staged release, seven end-to-end use cases, representative load, restore and signed UAT |

Laundry remains an existing customer workflow. It adds no requirement IDs. Keep restaurant service, transient hotel channels, statutory e-billing, surveillance and government identity integrations outside the enabled residential baseline pending explicit scope changes.
