# Design decisions — how four conflicting briefs were reconciled

Four separate briefs arrived for the same console. They disagree on palette,
currency and shell layout. This file records what was adopted, what was
rejected, and why, so the reasoning is not lost.

| # | Source | Asked for |
|---|--------|-----------|
| A | **Screenshots** of "HotelManager Pro" | Neutral monochrome, near-black primary buttons, light sidebar with count badges, tabbed module pages. *"make admin pannel exact like this"* |
| B | "Full Build Prompt" | React TS + Express + Docker monorepo, hotel modules |
| C | "Full UI Prompt" | Blue `#2563EB` primary, `#F8FAFC` canvas, Recharts, Indian names/INR. *"only use it if it enhance my system than before"* |
| D | "HMS Full Design Prompt" | Teal `#00BFA6` primary, dark mode default **+ light/dark toggle**, top-nav + per-module sidebar, ₹/Aadhaar/+91, multi-step wizards, donut charts |

## Palette — brief A wins

Brief A is the only one supplied as **actual images** with the instruction
"exact like this", so it is treated as the authority. The console is neutral
zinc monochrome: near-black primary actions, white cards, colour reserved for
meaning (KPI tiles, status dots, badges).

Briefs C (blue) and D (teal) were **not** adopted as the primary colour. This
is a cheap decision to reverse — the whole palette is one token block in
`src/app/globals.css` under `[data-scope="admin"]`. Changing `--brand` /
`--brand-hover` / `--brand-ink` there re-themes every page at once.

## Dark mode — brief D wins

Brief D explicitly asks for "light and dark mode both, light mode default, but
also light and dark mode button". That supersedes the earlier session
instruction to remove the dark toggle. Restored:

- `.dark` token blocks for both the public site and the console
- a pre-paint bootstrap script in `src/app/layout.jsx` (no flash of wrong theme)
- `ThemeToggle` in the console header

## Currency and identity — rejected

Briefs C and D assume India: ₹ / INR, Aadhaar numbers, `+91` dial codes,
Indian student names, GST (CGST/SGST/IGST).

NKD Boys Hostel is in **Naya Baneshwor, Kathmandu**. The build keeps:

- **NPR** currency, lakh-scaled compact formatting
- **`+977`** dial codes, 10-digit Nepali mobile numbers
- **Citizenship / passport** numbers, not Aadhaar — and rendered **masked**
- **13% VAT** (Nepal), not GST
- Nepali resident names, Kathmandu-area colleges
- Fiscal year in **BS** (`2083/84`)

Adopting ₹/Aadhaar would have made the data wrong for the actual property.

## Shell layout — brief A wins

Brief D wants a top nav bar with five module tabs plus a second per-module
sidebar. Brief A uses a single left sidebar with collapsible groups, and each
module is one page with a pill tab strip. Brief A's shape is kept, because it
scales to 13 module groups where five top-level tabs do not. Brief D's
sub-navigation is preserved as the **tab strip** on each module page, so every
sub-item in the sidebar deep-links to a tab via `?tab=`.

## Stack — Next.js kept

Brief B asks for a Vite/React-TS frontend + Express backend monorepo.
Rebuilding that way would discard every working page to ship less UI. Next.js
App Router already provides versioned route handlers under `src/app/api/v1/*`, so
the REST layer lands in the same repo. The PostgreSQL schema, RBAC middleware
contract and integration surface are documented in `docs/` rather than
half-implemented.

## Adopted from C and D (net additions)

These were genuine gaps in the previous build and were taken on:

- **Charts** — occupancy trend, revenue bars, collection donuts.
  Hand-rolled SVG (`src/components/admin/charts.tsx`) rather than Recharts or
  Chart.js: renders in server components, no hydration, print-safe, zero deps.
- **Colour-coded bed/room grid** — green available, amber partial, red full,
  grey out-of-service.
- **Attendance** — In / Out / On-leave split with a month calendar grid.
- **Complaints + Notice board** — replaced brief A's hotel-only "Travel Desk"
  group, which has little value for a student hostel.
- **Credit / Debit ledger** split, vendors, purchase orders, overdue ageing.
- **Furniture & asset inventory** with vendor orders and damage reports.
- **Emergency action** in the console header.
- **Multi-step wizard** pattern for admissions, and right slide-out drawers
  for detail views.
- **Export + entries-per-page** controls on data tables.
