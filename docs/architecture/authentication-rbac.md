# Staff identity and permission checks

The [server authentication module](../../src/server/auth.js) resolves sessions. The [permission catalogue](../../src/server/permissions.js) and role grants govern staff commands. The platform control plane, resident accounts and verified guardian relationships require separate authorization paths.

## Existing checks

1. A staff request resolves the deployment scope. A sign-in normalizes email, applies throttling and verifies the stored Argon2 hash. Address-derived throttling requires a trusted proxy which overwrites client-supplied address headers. Without one the shared bucket may throttle unrelated users.
2. The browser carries a random session token. The server stores its keyed digest with expiry, user and revocation state. Isolate the signing secret per deployment. Rotating it invalidates prior tokens.
3. Request-local session lookup reads the current user, active state, organization, role and permission rows. The route proxy handles early redirects. Session lookup establishes identity. Action authorization must still run on the server.
4. `requirePermission` accepts a single grant or alternatives. An array means any listed permission. For commands requiring several independent grants, check each one explicitly. A required password change blocks normal permission checks.
5. A tenant super administrator can satisfy ordinary permission tests inside the deployment. A sensitive checker, ownership test, separation of duties, approval limit or enabled feature must remain a separate condition. Never use a platform maintenance identity as a tenant super administrator.

## Verification obligations

| Actor | Positive path | Negative and revocation cases |
| --- | --- | --- |
| Reception | View assigned inquiry, add necessary details and request admission | Deny unrelated documents, finance overrides and password administration |
| Security desk | Record authorized visitor activity with minimal resident lookup | Deny payroll, unrelated guardian contacts, full resident files and billing |
| Finance | Review assigned entries and approve eligible transactions | Deny self-approval and cross-property access even by direct action invocation |
| Staff manager | Offboard employee while retaining historic attribution | Reuse of prior session after disablement must fail |
| Resident or guardian | Read only explicitly permitted records when portals become available | Reject unrelated IDs and revoked relationship immediately |
| Platform support | Scoped, expiring support under an approved procedure only | Deny access by default, irreversible financial actions and reuse after expiry |

Use [permission tests](../../tests/integration/verify-permissions.mts) and [administration tests](../../tests/integration/verify-admin.mts) as starting points. Navigation visibility alone is insufficient evidence. Invitations, privileged MFA and recovery, time-bounded staff grants, entitlement limits and customer-approved support must be assessed independently. See D16, D26 and D30 in the [decision register](../implementation/decision-register.md).
