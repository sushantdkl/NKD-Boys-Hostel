# Aayatra HMS system architecture

The proposed baseline is [SRS v1.0](../../AAYATRA_Hostel_Management_System_SRS_v1.0.docx), dated 28 December 2026. NKD is the reference customer. The [decision register](../implementation/decision-register.md) governs rollout. No customer onboarding or statutory transaction follows from this design.

## Current application

The repository contains a Next.js 16 App Router application and one npm lockfile. The public site, staff login and staff console share React, local fonts, Tailwind and theme tokens. Administrative server components load data. Interactive panels call server actions in `src/server/actions`. The existing console is JavaScript/JSX with some strict TypeScript components. Type checking alone does not establish correctness of JavaScript business rules.

The operational system uses PostgreSQL through `pg`, with SQL identifiers resolved by a local repository catalogue. `database/schema.sql` initializes fresh databases. See [database architecture](database-architecture.md) before evolving existing tenants. Public content, uploaded files, credentials and operational rows have distinct trust boundaries. The reference deployment originally used a single pool, the local filesystem and an NKD-specific seed.

## Target request path

1. Resolve a registered, active deployment and customer context before database or file access. Reject unrecognized scopes. See [tenant isolation](tenant-isolation.md).
2. Authenticate the staff session in that context and resolve grants on the server. Public intake, staff, future portals and platform operations require separate contracts.
3. Validate incoming commands and identifiers at the boundary. Authorize feature, action, hostel and record before projecting data. Keep presentation flags advisory.
4. Run domain checks against current records. Acquire locks, write source events and record a redacted audit entry in one transaction. Include the request fingerprint and result where retries are permitted.
5. Return a bounded projection with stable identifiers and safe errors. Refresh affected views only after commit. Route external work through a durable outbox when approved.

Keep the modular monolith until measurements justify additional infrastructure. An unimplemented stage remains an acceptance gap. Consult [gap analysis](../srs/gap-analysis.md), [traceability](../srs/requirements-traceability.md) and [domain boundaries](domain-boundaries.md) together.
