# Legacy mock data — not application code

These three files were the prototype's source of truth before the PostgreSQL
schema existed. They are kept **only as reference** while the remaining modules
are built, and nothing in `src/app/`, `src/components/` or `src/lib/` imports them.

Do not import them. Do not "temporarily" wire a screen to them to make it look
finished — that is precisely the failure mode this move guards against.

| File | Superseded by |
|---|---|
| `rooms.js` | `RoomType` / `Room` / `Bed` in `database/schema.sql`, seeded by `database/seed.mts`, read through `src/server/rooms/queries.js` |
| `people.js` | `Resident` / `Guardian` / `Stay` / `BedAssignment`, plus `Role` / `Permission` / `User` — the permission catalogue now lives in `src/server/permissions.js` |
| `finance.js` | `Invoice` / `InvoiceItem` / `Payment` / `PaymentPlan` / `Vendor` / `Expense` — being wired up in Phase 3 |

## Why they were kept rather than deleted

`finance.js` in particular encodes decisions worth carrying forward into
Phase 3: NPR service rates, the 13% Nepal VAT treatment, ageing bucket
definitions, expense categories and vendor shapes drawn from how the property
actually operates. Re-deriving those from scratch would risk losing detail that
was already thought through.

Once Phase 3 has modelled billing and accounts against real tables, this whole
directory can be deleted.
