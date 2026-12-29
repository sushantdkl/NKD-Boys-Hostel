# Initial gap analysis · 29 December 2026

This is the audit **before** the current implementation pass. The SRS describes an August mock application. The local working tree already contains a materially different implementation. The [matrix](requirements-traceability.md) tracks changes since this snapshot. No live customer rows or secrets were inspected for this inventory.

| Area | Repository evidence at intake | Remaining risk and first test |
| --- | --- | --- |
| Source and dependencies | Uncommitted relocation to `src/`, SQL baseline and tests. Next 16.3.1, React 19, Tailwind 4, Recharts, Zod, Argon2 and pg. No ORM dependency. | Preserve the working tree. Verify the lockfile and production build. TypeScript excludes JS checks. |
| Data integrity | 59 named domain tables and 3 attachment junctions. Unique active bed, stay, guardian and asset indexes. AuditLog and AttendanceEvent reject updates and deletes. | Active indexes do not prohibit all interval overlap. Test conflicting reservations, transfers and service blocks under contention. |
| Identity | Staff authentication, sessions, role permissions and navigation filters. A single database URL and role per user. | Broad reads, system administrator shortcuts and missing property grants make additional scopes unsafe. Test direct action calls and indirect joins. |
| Public surface | NKD-specific content, FormSubmit intake, local photos. No integrated Inquiry table. | Require consent, duplicate review and internal conversion before claiming a registered lead. |
| Residential | Admissions, assignments, transfers, checkout, local files, attendance and leave have code and tests. Visitor table and a disabled visitor tab. | Verify actual occupancy intervals, readmission, document safety, independent roll calls, portal consent and cleaning handoff. |
| Finance | Billing services issue invoices and allocate payments. Accounts queries include cash activity. No journal, chart, tender breakdown, deposit movement, business day or statement match model. | A cash activity list cannot establish GL integrity. Require explicit source links, independent balances and maker/checker approval before financial release. |
| Operations | Meal plans, purchase orders, stock movements, asset assignments, maintenance, housekeeping, laundry, shifts and payroll. | Test concurrent stock issue, service eligibility, stock valuation and linked posting once. Verify shift conflicts, payroll approval and access removal. |
| Navigation | `src/lib/nav.js` exposed short stays and retained unavailable bookings, channels, purchases, notices and visitor tabs. Legacy mock data remained in `docs/reference/`. | Restrict defaults to residential operation, prevent direct action bypass and regression-test disabled capabilities. |
| Reporting | Role-aware dashboard, report queries and charts. Local presentation and client-side lists. | Demonstrate bounded queries, aligned time boundaries, missing denominator handling and protected exports. |
| Operations readiness | Node tests and eight integration files targeting isolated PostgreSQL databases. No initial deployment manifest, production acceptance record or SLA evidence. | Rehearse upgrades and restore. Test load, privacy, failure recovery, accessibility and every critical use case. |

See the [module inventory](../implementation/module-status.md) and [technical debt](../implementation/technical-debt.md) for next work. The original customer installation, legal requirements, retention commitments, current financial controls and deployed configuration require separate review.
