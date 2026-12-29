# Architecture decisions

Engineering record for the proposed v1.0 SRS. Product and operational authorizations remain governed by the [decision register](../implementation/decision-register.md).

| Record | Disposition | Basis | Consequence and review trigger |
| --- | --- | --- | --- |
| A01 · Modular monolith | Retain existing boundary | Existing Next.js routes, service modules and PostgreSQL transactions cover interconnected workflows. | Share domain commands across entry points. Introduce independent infrastructure only with a measured need. |
| A02 · PostgreSQL access | Retain pg and SQL | The working tree already replaced the earlier ORM. SRS §21 allows the validated repository option. | Maintain SQL metadata in lockstep with mapped queries. Test constraints and direct SQL on PostgreSQL. |
| A03 · Tenant deployment | Restricted engineering mode pending D01 and D32 | Legacy global lookups cannot establish isolation inside shared data. | Restrict a deployment to one organization and one hostel. Do not attach a second property without grants, row ownership and scoped aggregate tests. |
| A04 · Action contracts | Extend the existing Server Actions | Duplicating all mutations as generic CRUD would introduce extra authorization paths. | Treat each action as a public boundary. Track HTTP resources and action modules separately. |
| A05 · Historical integrity | Preserve issued and observed facts | The SRS requires reproducible balances, immutable events and distinct status transitions. | Append corrections with source links. Accountants must resolve historical inconsistencies before cutover. |
| A06 · Temporal precision | Half-open assignment ranges under review | Adjacent transfer intervals need a non-overlapping boundary. | A prior release stamp may conflict with a date-only destination start. Check existing data and agree precision before pilot operation. |
| A07 · Services outside PostgreSQL | Pending provider agreement | A successful database commit cannot prove a provider received a message or settled funds. | Require durable delivery, signed settlement evidence, duplicate suppression and reconciliation before activation. |
| A08 · Release status | Evidence-based | Proposed requirements, partially tested paths and UAT are distinct. | Update the catalogue when controls and executable evidence change. Require named sign-off before deployment acceptance. |
