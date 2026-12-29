# Progress

Newest entry first. The plan and rules are in [prompt.md](prompt.md), sections 0 to 0.4.

## 29 December 2026 · Day 1

**Resume here:** FR-RES-002, save and resume an admission draft. The wizard keeps its answers only in the browser, so closing it loses them. Next file: `src/components/admin/residents/AdmissionWizard.jsx`. After that, start Day 2 with reservations.

### Done

- **Prisma.** The packages, schema folder and config are gone, and the configured local database has no Prisma tables. `database/migrations/060-access.sql` and `tests/upgrade.mjs` still name the old `_prisma_migrations` table because they are what removes it from an older database. 060 is already applied and checksummed, so it must stay unchanged.
- **Root files.** Removed `AGENTS.md`, `context.md` and `CHANGELOG.md`. Their working rules moved to `prompt.md`. `CLAUDE.md` now points there. `agentRules: false` in `next.config.mjs` stops Next.js recreating `AGENTS.md`.
- **Plan.** `prompt.md` has the folder layout, daily routine and seven-day plan.
- **FR-RES-007, duplicate review.** Admission compares phone, email and ID number with existing residents. Spacing, punctuation and Nepali digits do not hide a match. Staff must choose readmission or record why it is a different person. Decisions are append-only. The server repeats the check under lock when saving.
- **FR-RES-008, readmission.** A returning resident keeps the same record, code, recorded name, old stays and invoices, and gets a new stay. An open stay, a blocked resident or a date before the last checkout is refused.
- **Defect fixed.** The ID number typed during admission was discarded unless a scan was attached. It is now always stored, in a table that ordinary profile reads do not touch.

- **Folders, second pass.** Removed `scripts/` and `config/`. Database files are in `database/`, with numbered changes in `database/migrations/`. The test runner and upgrade test are in `tests/`. Deleted the `whoami` and `setup-env` helpers. Copy `.env.example` to `.env` instead.
- **Settings.** `src/server/config.js` is the only file under `src/` that reads environment variables.
- **Startup check.** The app now also refuses a database that is missing migration 070.

### Files and database

- New: `database/migrations/070-resident-identity.sql`, `src/server/residents/identity.js`, `src/components/admin/residents/DuplicateReview.jsx`, `tests/integration/verify-readmission.mts`.
- Changed: admission service, resident actions, resident validation, error codes, admission wizard, upgrade check, test runner.
- 070 was rehearsed, then applied to the local `nkdboyshostel` database. Run `npm run db:migrate` on any other copy.

### Tests

- Lint, type check, production build and 40 unit tests passed.
- All 14 database suites and the upgrade check passed on disposable databases, including the new readmission suite. The upgrade check also covers copying ID numbers from older documents.
- Browser check in Chromium at 360 px: signed in, entered a returning resident's details, was held at the review step until a choice was made, and completed the readmission. No page errors or sideways scrolling. The "different person" path was tested in the database suite, but only up to the reason prompt in the browser.

### Still open

- FR-RES-007: there is no screen to merge two existing duplicate records. Admission review only prevents new ones.
- FR-RES-008: draft, temporarily absent and archived states do not exist yet.
- A returning resident whose phone, email and ID have all changed is not matched, and cannot yet be readmitted from their profile.
- Nothing from this session is committed.

## 29 December 2026 · Phase A audit (earlier session)

Read the complete proposed DOCX, 28 sections and 210 IDs. Audited routes, services, repository, schema, auth guards, scripts, dependencies and tests. The preceding frontend report is historical. Existing strengths include transaction-based workflows and integrity tests. Unscoped data, client-only first-password flow guards, external public form handling, missing journal/deposit controls, incomplete role enforcement and the absence of a migration runner block acceptance. No SRS item is accepted at baseline. Next work covers FR-ORG-005, FR-IAM-001/002, FR-API-008, NFR-OPS-005/006 and independent residential, finance and inventory fixes. Preserve the existing uncommitted changes.

## Frontend progress · 28 December 2026

[Audit and workflow inventory](docs/FRONTEND_AUDIT.md) · [Setup and project layout](README.md)

[Public homepage](docs/previews/home.png) · [Operations dashboard](docs/previews/operations.png) · [Mobile bed map](docs/previews/mobile-beds.png)

Previews use the isolated test property. The activity log contains test actions.

### Delivered

- Shared forest and neutral light/dark tokens, local variable Inter via Next Font, Lucide icons, a shared hostel mark and keyboard focus styles.
- Responsive console shell, persisted desktop rail, active navigation groups, permission-filtered search, profile controls, task counts and a hostel call link. The earlier emergency success screen simulated dispatch.
- Shared typed controls, metrics, tables, date range, headings, native dialogs and drawers. Client-side confirmation buttons respect pending transitions. Route loading and recovery states cover the console.
- All 13 module routes and 42 feature panels use the updated system. The five unbuilt tabs retain explanatory routes and stay out of navigation.
- Operations uses selected bed fields, grouped resident counts, database rent and open balance sums, a work queue and recent audit summaries. Finance, document and audit views respect permissions.
- Recharts covers floor occupancy, service status, weekly assignments, accounts, meals, housekeeping, invoice totals, receipts, expenses, admissions, departures, stock categories and case status. Weekly snapshots use assignment dates and release times in UTC.
- Public content renders on the server. The six existing Unsplash illustrations are served locally through Next Image. Native links handle section navigation. The menu and theme switch remain interactive.
- Removed Framer Motion, external font/icon stylesheets, unused chart and prototype components, duplicate attendance and housekeeping reads and a repeat expense query. Staff pickers receive limited fields. The admission form and Recharts implementation load on demand.

### Verification

- Lint, strict TypeScript, 33 Node tests and the production build passed. The default Turbopack build generated all 20 page entries. The Recharts implementation chunk measured about 127 KiB gzipped and was absent from the homepage script list.
- A separate PostgreSQL 17 cluster ran both migrations and the seed. Seven repository checks passed with 307 assertions across invariants (18), permissions (26), admissions (42), attendance (40), billing (53), operations (52) and administration (76). These scripts write test records. Use a disposable database.
- Browser coverage includes Chromium at 375, 820 and 1366 pixels across 64 console URLs, including the five explanatory tabs. The public menu was checked at 360 pixels. Checks included password change, theme and rail switching, keyboard search, accessible sorting, room filtering, the admission dialog and room form. The inventory report, bed detail drawer and sign-out also passed. No document overflow or automated axe violations were detected in the final tested views. The tab strip and wide tables scroll within their own containers. Browser tests blocked external requests, including the Google Maps iframe, which produced a cross-origin warning. Map loading and third-party form delivery were outside these checks.

### Remaining work

- Strict checks cover TypeScript files. Existing JSX panels and JavaScript services have not all migrated. Other browsers, assistive technology and every possible record and dialog state need further manual review.
- The public gallery uses illustrative images. Confirm real room availability, advertised rates and photos with the hostel. The public form and phone links were not submitted during testing.
- Alert counts refresh with a server render. No push service or emergency dispatch backend exists. S3, room bookings, channel integrations, mess purchases, the notice board and visitor log remain outside this frontend change.
