# NKD Boys Hostel

This repository runs the public website and staff console for NKD Boys Hostel in Naya Baneshwor, Kathmandu. Visitors can explore rooms and facilities, get directions and send an inquiry. Staff use a separate, permission-controlled console for hostel operations.

The app uses Next.js 16.3.1 (App Router), React 19, Tailwind CSS 4, Lucide and Recharts. New shared components use strict TypeScript alongside existing JavaScript modules. Server actions use Zod for validation and node-postgres (`pg`) with local PostgreSQL for persistence.

## Run locally without a database

Use Node.js 22.12 or later in the 22.x line, or Node.js 24, with npm. From the repository root, run the following commands.

```sh
npm ci
cp -n .env.example .env
npm run dev
```

Open [the homepage](http://localhost:3000) or [the sign-in screen](http://localhost:3000/admin/login). Fill in `.env` as its comments describe. The public page works with `DATABASE_URL` empty.

The public page uses static content. Inquiries go to FormSubmit and WhatsApp links open a conversation. Neither action creates a booking in the console. The app serves its own photos, icons and Inter font. The map uses Google Maps.

## What’s implemented

| Area | Routes | Features in the code |
| --- | --- | --- |
| Public site | `/` | Facilities, room options, illustrative gallery, resident life, directions and inquiry form |
| Access | `/login`, `/admin/login`, `/admin/change-password` | Login redirect, password changes, database sessions and permission checks |
| Front desk | `/admin`, `/admin/rooms`, `/admin/residents` | Operations overview, bed assignments, admissions, check-in/out, identity documents and attendance |
| Finance | `/admin/billing`, `/admin/accounts` | Invoices, payments, expenses, tax, ledger, vendors and overdue balances |
| Operations | `/admin/mess`, `/admin/inventory`, `/admin/housekeeping`, `/admin/laundry`, `/admin/notices` | Meal plans, kitchen stock, purchasing, assets, cleaning, maintenance, laundry and complaints |
| Administration | `/admin/staff`, `/admin/users`, `/admin/reports`, `/admin/settings` | Staff schedules, payroll, roles, sessions, audit history, reports and configuration |

These routes exist in the application. Authenticated workflows require a configured database and separate integration testing. [Navigation](src/lib/nav.js) still disables room bookings, channel integrations, mess purchases, the notice board and the visitor log. S3 storage is a stub.

## Environment

Keep `.env` private. Compare an existing file with [.env.example](.env.example) when upgrading. Restart the server after changes.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Empty for public development. Set a PostgreSQL connection URL for sign-in and console operations. |
| `SESSION_SECRET` | Create with `openssl rand -hex 32`. Keep stable across server instances and use a separate value in production. |
| `SESSION_TTL_HOURS` | Session lifetime, default 12 hours. |
| `STORAGE_PROVIDER`, `STORAGE_LOCAL_DIR`, `STORAGE_MAX_UPLOAD_MB` | Use `LOCAL`. Defaults to `./storage` with a 15 MB limit. Deploy with persistent writable storage outside the public directory. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | Initial administrator details. Choose a password. No account exists until seeding. |

### Connect the admin console to local PostgreSQL

For an existing NKD database, set `DATABASE_URL` in `.env` and restart Next.js. Skip initialization and seeding. Run `npm run db:rehearse` to test pending migrations without saving them, then `npm run db:migrate` to apply them.

For a fresh installation, start local PostgreSQL and run `createdb nkd_hostel`. Set `DATABASE_URL` to a URL such as `postgresql://USER:PASSWORD@localhost:5432/nkd_hostel` with your local credentials. Verify the target and admin settings before running these commands.

```sh
npm run db:init
npm run db:seed
```

Initialization applies the SQL baseline in a transaction to an empty database. The seed writes the property, inventory catalogue, roles, permissions and initial administrator. Running it again can overwrite operational settings and role assignments. Sign in with the seed credentials and change the password. Use `npm run db:reset-admin` to restore the configured local admin password and revoke that account’s sessions.

## Project layout

- [src/app/](src/app/) contains routes, layouts and global styles. [src/app/_landing/](src/app/_landing/) holds homepage content and responsive navigation. The `(console)` route group shares the authenticated layout.
- [src/components/admin/](src/components/admin/) contains the console shell, shared controls and feature panels.
- [src/lib/public-hostel.js](src/lib/public-hostel.js) holds shared public contact details, maps and WhatsApp links.
- [src/server/](src/server/) contains authentication, permissions, actions, domain services and storage. [src/lib/validation/](src/lib/validation/) contains input schemas.
- [database/schema.sql](database/schema.sql) defines the PostgreSQL schema. [database/migrations/](database/migrations/) holds numbered changes. [tests/](tests/) exercises the application on disposable databases.
- [src/server/db/](src/server/db/) owns the connection pool, parameterized queries and transactions. Keep its field and relation catalogue in `tables.js` aligned with SQL changes. Use `db.transaction` for multi-step operations and pass its transaction client to every participating query.
- [docs/](docs/) contains design decisions, historical implementation notes and archived mock data.

## Frontend conventions

- Edit [design tokens](src/app/globals.css) for colors, typography, spacing, focus states and surfaces. The public site uses warm paper tones. The console sets neutral surfaces under `data-scope="admin"`. Both share forest actions and the same dark mode preference.
- Use [core components](src/components/admin/core/) and [the UI exports](src/components/admin/ui.jsx) for new tables, inputs, dialogs, drawers, headings and metrics. Keep client state in interactive panels. Private data stays in server queries and actions.
- [Navigation](src/lib/nav.js) defines module and tab labels, availability and permissions. Module pages and server actions enforce access. Use Ctrl/⌘+K for module search and Ctrl/⌘+B for the sidebar. Escape closes dialogs.
- [Dashboard queries](src/server/dashboard.js) derive occupancy from assignments and service condition from bed status. Available beds are unassigned and ready in active rooms. Monthly rent excludes meals. Outstanding balances include invoices that are still within terms.
- [Report charts](src/components/admin/reports/ReportChart.tsx) reuse the selected report. Weekly occupancy shows assigned beds because historical capacity is unavailable. Amounts are in NPR. Trends only show months with records. Charts have text alternatives, and the original tables remain available.
- The alert menu shows a snapshot of pending work when the shell renders. Emergency contact opens a phone link to the hostel. There is no automatic dispatch, staff broadcast or door control.

See [frontend audit](docs/FRONTEND_AUDIT.md) and [implementation and test notes](progress.md).

## Checks and production build

| Command | Purpose |
| --- | --- |
| `npm test` | Unit tests for navigation, assignment history, money and billing validation |
| `npm run typecheck` | Strict TypeScript checks. Legacy JSX is outside strict checking. |
| `npm run lint` | ESLint checks |
| `npm run build` | Build for production with Webpack |
| `npm run check` | Run lint, type checking, unit tests and the production build |
| `npm run test:db` | Run PostgreSQL integration tests on disposable local databases |
| `npm start` | Serve a successful production build |

The database tests use `TEST_DATABASE_URL` (default `postgresql://localhost/postgres`) with a local role allowed to create databases. The runner creates a seeded template, clones it for each suite and removes the test databases afterward. Add part of a suite name to run one, for example `npm run test:db -- readmission`. It leaves the normal application database alone.

Before launch, confirm the public room rates and photos, verify the FormSubmit recipient, test authenticated workflows against a disposable PostgreSQL instance and check backup and restore procedures for both PostgreSQL and uploaded files.

## Working on this project

Start with [prompt.md](prompt.md) for the rules, folder layout and day plan, then [progress.md](progress.md) for the current state. Requirements are in the [SRS catalogue](docs/srs/requirements-catalog.md). This is a development build. The release gates and policy decisions in the SRS remain pending.
