# Frontend audit · December 2026

## Starting point

The App Router serves a marketing page, login alias, sign-in and password-change forms, a dashboard and thirteen modules. The app is JavaScript/JSX with TypeScript tooling. No context.md or progress.md was present. AGENTS.md requires the installed Next 16 guides. The existing README describes local setup.

The proxy checks cookie presence. The server layout resolves a cached session and handles expiry and mandatory password changes. Pages check permissions and resolve deep-linked tabs. Client panels call server actions backed by validation, domain services, PostgreSQL and audit writes. Keep these boundaries, avoid shared caches for private records and expose only presentation data.

## Findings before implementation

- The homepage hydrates static copy and images for menu state, scrolling and Framer Motion. Hex colors, animated transforms, gradients, rounded panels and glyph icons bypass the theme. The root downloads four Google font families and a remote icon stylesheet. Login uses another blue palette.
- Admin tokens replace forest with zinc. Accent stripes, bright icon tiles, micro-labels, duplicate headings, navigation counters and multiple rail controls compete with data. The saved rail width leaks into mobile. Closed navigation links remain keyboard reachable.
- Topbar alerts and the emergency success screen are hardcoded. There is no dispatch integration. Search ignores permissions. The footer repeats static facts.
- The dashboard loads the full property graph, separate bed and room counts, detailed stays and room types. Rent is summed in JS. Availability and service condition differ. Show real aggregates and distinguish these concepts. Existing SVG charts have no shared interactive tooltip. Historical sellable capacity is unavailable.
- A single client UI file handles tables, forms, cards and overlays. Sort headers and selectable rows rely on clicks. Modal and drawer duplicate markup and listen globally for Escape. Missing route loading and recovery states affect all modules.

## Workflow inventory

| Route group | Existing panels to preserve | Review focus |
| --- | --- | --- |
| Rooms | Bed map, rooms, types, check-in/out | State legend, room editing, assignment drawer |
| Residents | Long and short stays, admissions, KYC, attendance | Admission steps, document decisions, attendance and leave dialogs |
| Mess | Menu, counts, plans, kitchen stock | Weekly table, quantities, subscription forms |
| Housekeeping and laundry | Tasks, maintenance, daily report, orders, pricing, deliveries | Status controls, task dialogs, report distribution |
| Inventory | Stock, assets, suppliers, purchase orders | Movement drawers, asset actions, reorder status |
| Billing | Pending and paid invoices, payments, expenses, tax | Confirmation, allocations, NPR alignment |
| Accounts | Overview, credit, debit, vendors, overdue | Ageing, ledger details, category charts |
| Staff | Records, shifts, payroll, attendance | Restricted payroll, schedules and leave |
| Notices | Complaints | Complaint resolution and assignment |
| Users | Accounts, roles, sessions, audit | Restricted tabs, session revocation, audit detail |
| Reports | Property, residents, money, people, operations | Date ranges, exports, chart and table consistency |
| Settings | Property configuration | Form grouping and validation |

Keep disabled tabs gated. Use native dialogs, shared field and table behavior, locally served typography and semantic tokens. Load chart code on demand. Verify against the installed framework, a browser and isolated data without changing real credentials.
