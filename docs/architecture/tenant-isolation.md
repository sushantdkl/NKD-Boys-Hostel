# Tenant isolation

**Proposed control model, subject to D01–D04.** An organization is a customer boundary. A hostel is a property within it. A grant at one property gives no access to siblings. A platform operator has no customer session by virtue of platform access.

| Boundary | Required control | Evidence required before expanding access |
| --- | --- | --- |
| Domain and request | Bind an approved hostname to an active deployment at a trusted ingress. Reject unknown hosts, suspended customers and untrusted forwarded headers. Client fields may narrow an authorized query, never choose credentials. | Exercise unknown host, tenant mismatch, disabled mapping and substituted IDs. |
| Database | Isolate the database role, credential and pool per tenant. With a fixed single-database process, route customers to separate instances. Validate the expected organization and permitted hostel scope before use. Deny ambiguous scope. | Repeat tests with identical record IDs in two independent databases. Reject misconfigured deployment. |
| Hostel | Require explicit actor grants for every requested hostel. Derive ownership by joins for indirect records such as assignments and attachments. Intersect aggregates and exports with these grants before counting. | Attempt sibling property reads, writes and totals using the same principal. If granular grants are absent, keep additional properties disabled. |
| Features and authentication | Require active entitlement, session, role grant and resource scope together. Recheck after revocation and before delayed delivery. | Replay a previous session against a second tenant and a disabled module. |
| Files and diagnostics | Isolate private roots and backup keys. Resolve file IDs to authorized ownership. Restrict logs to opaque references, outcome and correlation. | Deny public static access, substituted keys and disallowed document states. |
| Cache, jobs and exports | Avoid shared caching of private responses. Partition jobs by customer, hostel and operation. Revalidate audience when sending. | Check two users with different grants, retries after suspension, and queued exports after revocation. |
| Support | Keep support access unavailable until an approved, expiring grant, banner, audit and financial restrictions are demonstrated. | Access should end on expiry or revocation. |

## Lifecycle to rehearse

1. Approve identifier, host, custody and residency. Provision isolated secrets, role, database, file namespace and recovery key access. Never copy another customer's seed, files, sessions or business data.
2. Apply reviewed schema versions to a disposable copy. Compare source identifiers, balances, row counts and historical intervals. Configure approved masters, local timezone, feature limits, branding, opening controls and users.
3. Verify unauthorized and normal cases before exposing routing. Restrict each service account to the minimum privileges for its function.
4. For suspension, stop traffic and scheduled work, revoke sessions, retain history under policy and record actor and reason. Require fresh readiness checks to restore access.
5. Rehearse restoring a matching set of database, files and configuration to an isolated target. Verify both ownership and balances before switching the route. Keep other tenants independent.

The original unscoped repository and NKD seed do not justify a shared database deployment. A proposal to share customer rows requires separate approval and equivalent tested isolation.

## Restricted implementation

[Deployment scope](../../src/server/platform/scope.js) checks the request host against the configured host and compares the selected database to the expected organization ID and hostel code. Production requires all three deployment values. The application does not derive a database URL from user input. Development without an explicit host allows loopback names only. [Platform SQL](../../database/migrations/010-platform.sql) limits each database to a single organization and hostel. This restriction is stronger than an application count check and prevents adding a second property to an unscoped legacy installation. Inactive and mismatched property contexts must be refused.

This design cannot yet offer switching between several properties in one organization, platform lifecycle administration or cross-hostel reports. Validate public rendering, route handlers, command-line jobs, private file roots and every operational entry point separately before making a broader isolation claim.
