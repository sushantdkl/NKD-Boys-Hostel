# Domain boundaries

The application keeps feature logic in server modules, shared presentation in `src/components`, route coordination in `src/app` and boundary schemas in `src/lib/validation`. Server actions call the owning services. Reuse the same commands for approved future HTTP interfaces and workers. The table describes ownership and required handoffs, including pending capabilities.

| Owner under src/server | Authoritative decision | Handoff and prohibited shortcut |
| --- | --- | --- |
| platform, auth, permissions | Deployment, staff identity, session and action authorization | Resolve actor from server context. Ignore client claims about account privileges. |
| inquiries, residents | Prospect state, safe contact handling, conversion, resident identity and admission | Attach conversion to the committed resident. Leave recoverable conflicts available for review. |
| rooms, residents | Bed eligibility, assignments and release | Availability must be checked again under lock. A room label or cached summary cannot allocate a bed. |
| attendance | Movement, corrections, absence and leave records | Project eligibility into meal counts. Never infer an actual exit only from a leave approval. |
| billing | Price calculation, invoice issue, allocation, receipt and refund | Refer to original records, enforce checker approval and reconcile exact amounts before commit. |
| accounts | Vendor and expense administration and current cash activity | Future posting must use canonical source events. Do not label a grouped cash report as a trial balance. |
| inventory | Stock movements, purchase receipt, asset custody and damage evidence | Link procurement quantities once. Damage assessment alone cannot create a resident debit. |
| mess | Plans, subscriptions, menus and meal counts | Planned portions leave inventory unchanged. Separate included service from a chargeable event. |
| operations | Complaints, maintenance, housekeeping and laundry | Keep service blocks through the required inspection. Laundry is existing customer scope outside the core SRS acceptance count. |
| admin | Staff, payroll, roles, settings and configuration | Keep former actors attributable. A payroll draft has no authority to change cash. |
| reports, dashboard, attention | Authorized projections of current records | Preserve filters, time boundaries and definition. Keep counts and links within the same audience. |
| audit, storage, db | Evidence, private file references and atomic persistence | Do not publish storage paths or log sensitive fields. Keep redacted evidence in the source transaction. |

## Acceptance paths

UC-01 links inquiry, admission, required documents, stay, assignment and charges. UC-02 requires the billing run and balanced posting. UC-03 connects collections to cashier close and clearing. UC-04 links transfer history to independent leave and movement. UC-05 combines inspection, verified liability, settlement and cleaning. UC-06 ties actual meal service and work orders to stock. UC-07 requires validated import, reconciliation, restore and limited support. At each boundary test normal operation, denied access, invalid transitions, retries, contention, network loss, rollback and attributable audit.
