import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { conflict, forbidden, invalid, notFound, ruleViolation } from "@/server/result";
import { issueTemporaryGrant } from "@/server/platform/temporary";
import { PERMISSION_CODES, SUPER_ADMIN_CODE } from "@/server/permissions";
import { accessState, hashPassword } from "./sessions.js";

/* Console accounts, roles and sessions. Rules:
     * nobody can grant or take over more authority than they hold
     * the last unrestricted super admin cannot be removed or time-limited
     * deactivation and password reset end live sessions immediately */

async function loadRole(tx, organizationId, roleId) {
  const [role] = await tx.rows`
    SELECT r.id, r.name, r.code, r."isSystem",
      ARRAY(SELECT p.code FROM "RolePermission" rp JOIN "Permission" p ON p.id = rp."permissionId"
        WHERE rp."roleId" = r.id ORDER BY p.code) AS permissions
    FROM "Role" r WHERE r.id = ${roleId} AND r."organizationId" = ${organizationId}`;
  if (!role) throw notFound("Role");
  return role;
}

async function loadUser(tx, organizationId, userId) {
  const [user] = await tx.rows`
    SELECT id, email, "fullName", phone, status, "roleId", "accessStartsAt", "accessEndsAt", "mustChangePassword"
    FROM "User" WHERE id = ${userId} AND "organizationId" = ${organizationId} FOR UPDATE`;
  if (!user) throw notFound("User");
  user.role = await loadRole(tx, organizationId, user.roleId);
  return user;
}

/* Serialise identity administration per organization and read the actor's
   authority from the database, so a concurrent demotion is respected. */
async function administer(session, permission, work) {
  const organizationId = session?.user?.organizationId;
  if (!organizationId) throw forbidden();
  return db.transaction(async (tx) => {
    await tx.rows`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR NO KEY UPDATE`;
    const [actor] = await tx.rows`SELECT id, "roleId" FROM "User"
      WHERE id = ${session.user.id} AND "organizationId" = ${organizationId} AND status = 'ACTIVE'`;
    if (!actor) throw forbidden();
    actor.role = await loadRole(tx, organizationId, actor.roleId);
    actor.isSuperAdmin = actor.role.code === SUPER_ADMIN_CODE;
    if (!actor.isSuperAdmin && !actor.role.permissions.includes(permission)) throw forbidden();
    return work(tx, organizationId, actor);
  });
}

function withinAuthority(actor, role) {
  if (actor.isSuperAdmin) return true;
  return role.code !== SUPER_ADMIN_CODE && role.permissions.every(code => actor.role.permissions.includes(code));
}

function assertAuthority(actor, role) {
  if (!withinAuthority(actor, role)) throw forbidden("That role has more access than your own account.");
}

function checkWindow({ accessStartsAt, accessEndsAt }) {
  if (accessStartsAt && accessEndsAt && accessEndsAt <= accessStartsAt) {
    throw invalid("Access must end after it starts.", { accessEndsAt: ["Access must end after it starts."] });
  }
}

async function revokeAll(tx, userId, reason) {
  const revoked = await tx.rows`UPDATE "Session" SET "revokedAt" = now(), "revokedReason" = ${reason}
    WHERE "userId" = ${userId} AND "revokedAt" IS NULL RETURNING id`;
  return revoked.length;
}

export async function listUsers() {
  const users = await db.rows`
    SELECT u.id, u.email, u."fullName", u.phone, u.status, r.id AS "roleId", r.name AS "roleName", r.code AS "roleCode",
      u."mustChangePassword", u."lastLoginAt",
      CASE WHEN u."lockedUntil" > now() THEN u."lockedUntil" END AS "lockedUntil",
      u."failedLoginCount", st.code AS "staffCode", st.designation, u."accessStartsAt", u."accessEndsAt",
      (SELECT count(*)::int FROM "Session" s WHERE s."userId" = u.id AND s."revokedAt" IS NULL AND s."expiresAt" > now()) AS "activeSessions"
    FROM "User" u JOIN "Role" r ON r.id = u."roleId" LEFT JOIN "Staff" st ON st."userId" = u.id
    ORDER BY u.status, u."fullName"`;
  const now = new Date();
  return users.map(user => ({ ...user, accessState: accessState(user, now) }));
}

/** Roles the actor may assign and staff records free to link. */
export async function accountOptions(session) {
  const roles = await db.rows`
    SELECT r.id, r.name, r.code, ARRAY(SELECT p.code FROM "RolePermission" rp JOIN "Permission" p ON p.id = rp."permissionId"
      WHERE rp."roleId" = r.id) AS permissions
    FROM "Role" r WHERE r."organizationId" = ${session.user.organizationId} ORDER BY r.name`;
  const actor = { isSuperAdmin: session.isSuperAdmin, role: { permissions: [...session.permissions] } };
  const staff = await db.rows`SELECT id, "fullName", designation FROM "Staff"
    WHERE "userId" IS NULL AND status NOT IN ('RESIGNED','TERMINATED') AND "hostelId" = ${session.user.hostelId}
    ORDER BY "fullName"`;
  return { roles: roles.filter(role => withinAuthority(actor, role)).map(({ id, name }) => ({ id, name })), staff };
}

export async function listSessions() {
  return db.rows`
    SELECT s.id, u.id AS "userId", u."fullName" AS "userName", u.email AS "userEmail", r.name AS "roleName",
      s."ipAddress", s."userAgent", s."createdAt", s."lastActiveAt", s."expiresAt", s."revokedAt", s."revokedReason",
      (s."revokedAt" IS NULL AND s."expiresAt" > now()) AS "isLive"
    FROM "Session" s JOIN "User" u ON u.id = s."userId" JOIN "Role" r ON r.id = u."roleId"
    ORDER BY s."lastActiveAt" DESC LIMIT 200`;
}

export async function listRolesWithPermissions() {
  return db.rows`
    SELECT r.id, r.name, r.code, r.description, r."isSystem",
      (SELECT count(*)::int FROM "User" u WHERE u."roleId" = r.id) AS "userCount",
      ARRAY(SELECT p.code FROM "RolePermission" rp JOIN "Permission" p ON p.id = rp."permissionId"
        WHERE rp."roleId" = r.id ORDER BY p.code) AS permissions,
      r.code = ${SUPER_ADMIN_CODE} AS "isSuperAdmin"
    FROM "Role" r ORDER BY r.name`;
}

export async function listAuditLog({ limit = 200, action, userId } = {}) {
  return db.rows`
    SELECT a.id, a.action, a.entity, a."entityId", a.summary, a.changes, a.metadata, a."ipAddress", a."createdAt",
      COALESCE(u."fullName", 'System') AS "userName", u.email AS "userEmail"
    FROM "AuditLog" a LEFT JOIN "User" u ON u.id = a."userId"
    WHERE (${action ?? null}::text IS NULL OR a.action::text = ${action ?? null})
      AND (${userId ?? null}::text IS NULL OR a."userId" = ${userId ?? null})
    ORDER BY a."createdAt" DESC LIMIT ${Math.min(Math.max(Number(limit) || 200, 1), 500)}`;
}

export async function createUser(input, session) {
  const window = { accessStartsAt: input.accessStartsAt ?? null, accessEndsAt: input.accessEndsAt ?? null };
  checkWindow(window);
  if (accessState(window) === "EXPIRED") throw invalid("Access end must be in the future.");
  const passwordHash = await hashPassword(input.temporaryPassword);

  return administer(session, "users.user.manage", async (tx, organizationId, actor) => {
    const [existing] = await tx.rows`SELECT id FROM "User" WHERE email = ${input.email}`;
    if (existing) throw conflict("A user with that email already exists.");
    const role = await loadRole(tx, organizationId, input.roleId);
    assertAuthority(actor, role);

    /* Issued passwords are always temporary. */
    const [user] = await tx.rows`
      INSERT INTO "User" (id, "organizationId", email, "fullName", phone, "passwordHash", status, "roleId",
        "mustChangePassword", "passwordChangedAt", "accessStartsAt", "accessEndsAt", "updatedAt")
      VALUES (gen_random_uuid()::text, ${organizationId}, ${input.email}, ${input.fullName}, ${input.phone ?? null},
        ${passwordHash}, 'ACTIVE', ${role.id}, true, now(), ${window.accessStartsAt}, ${window.accessEndsAt}, now())
      RETURNING *`;
    await issueTemporaryGrant(tx, user.id, passwordHash);

    if (input.staffId) {
      const [linked] = await tx.rows`UPDATE "Staff" st SET "userId" = ${user.id}, "updatedAt" = now()
        FROM "Hostel" h WHERE h.id = st."hostelId" AND h."organizationId" = ${organizationId} AND st.id = ${input.staffId}
          AND st."userId" IS NULL AND st.status NOT IN ('RESIGNED','TERMINATED') RETURNING st.id`;
      if (!linked) throw ruleViolation("That staff record is unavailable or already linked to an account.");
    }

    await recordAudit({ tx, session, action: "CREATE", entity: "User", entityId: user.id,
      summary: `Created console account for ${user.fullName} (${user.email}) as ${role.name}`,
      metadata: { role: role.code, ...window } });
    return user;
  });
}

export async function updateUser(input, session) {
  return administer(session, "users.user.manage", async (tx, organizationId, actor) => {
    const user = await loadUser(tx, organizationId, input.userId);
    assertAuthority(actor, user.role);
    const role = input.roleId && input.roleId !== user.roleId ? await loadRole(tx, organizationId, input.roleId) : user.role;
    assertAuthority(actor, role);
    const status = input.status || user.status;
    const window = {
      accessStartsAt: input.accessStartsAt !== undefined ? input.accessStartsAt : user.accessStartsAt,
      accessEndsAt: input.accessEndsAt !== undefined ? input.accessEndsAt : user.accessEndsAt,
    };
    checkWindow(window);
    const windowChanged = String(window.accessStartsAt) !== String(user.accessStartsAt)
      || String(window.accessEndsAt) !== String(user.accessEndsAt);
    if (windowChanged && window.accessEndsAt && window.accessEndsAt <= new Date()) {
      throw invalid("Access end must be in the future. Deactivate the account to end access now.");
    }

    /* Guard against locking everybody out of the console. */
    if (user.role.code === SUPER_ADMIN_CODE && user.status === "ACTIVE" &&
        (role.code !== SUPER_ADMIN_CODE || status !== "ACTIVE" || (windowChanged && (window.accessStartsAt || window.accessEndsAt)))) {
      const [{ others }] = await tx.rows`SELECT count(*)::int AS others FROM "User" u JOIN "Role" r ON r.id = u."roleId"
        WHERE r.code = ${SUPER_ADMIN_CODE} AND u."organizationId" = ${organizationId} AND u.status = 'ACTIVE'
          AND u.id <> ${user.id} AND u."accessEndsAt" IS NULL AND (u."accessStartsAt" IS NULL OR u."accessStartsAt" <= now())`;
      if (others === 0) {
        throw ruleViolation("That is the last active super admin. Promote somebody else first, or nobody will be able to manage the console.");
      }
    }

    const [updated] = await tx.rows`
      UPDATE "User" SET "fullName" = ${input.fullName || user.fullName},
        phone = ${input.phone !== undefined ? input.phone ?? null : user.phone},
        "roleId" = ${role.id}, status = ${status},
        "accessStartsAt" = ${window.accessStartsAt}, "accessEndsAt" = ${window.accessEndsAt}, "updatedAt" = now()
      WHERE id = ${user.id}
      RETURNING id, email, "fullName", phone, status, "roleId", "accessStartsAt", "accessEndsAt"`;
    updated.role = role;

    if (status !== "ACTIVE" && input.status) await revokeAll(tx, user.id, `Account ${status.toLowerCase()}`);
    else if (windowChanged) {
      if (accessState(window) !== "OPEN") await revokeAll(tx, user.id, "Access window changed");
      /* Keep an unused temporary grant usable once the new window opens. */
      if (user.mustChangePassword && window.accessStartsAt) {
        await tx.rows`UPDATE "PasswordResetToken"
          SET "expiresAt" = GREATEST("expiresAt", (${window.accessStartsAt}::timestamptz AT TIME ZONE 'UTC') + interval '1 hour')
          WHERE "userId" = ${user.id} AND "usedAt" IS NULL AND "expiresAt" > now()`;
      }
    }

    const roleChanged = role.id !== user.roleId;
    const iso = value => value ? value.toISOString() : null;
    await recordAudit({ tx, session, action: roleChanged ? "ROLE_CHANGE" : "UPDATE", entity: "User", entityId: user.id,
      summary: roleChanged ? `Changed ${user.fullName}'s role from ${user.role.name} to ${role.name}` : `Updated ${user.fullName}`,
      before: { role: user.role.code, status: user.status, accessStartsAt: iso(user.accessStartsAt), accessEndsAt: iso(user.accessEndsAt) },
      after: { role: role.code, status, accessStartsAt: iso(updated.accessStartsAt), accessEndsAt: iso(updated.accessEndsAt) } });
    return updated;
  });
}

export async function resetUserPassword(input, session) {
  const passwordHash = await hashPassword(input.temporaryPassword);
  return administer(session, "users.user.reset_password", async (tx, organizationId, actor) => {
    const user = await loadUser(tx, organizationId, input.userId);
    assertAuthority(actor, user.role);
    await tx.rows`UPDATE "User" SET "passwordHash" = ${passwordHash}, "mustChangePassword" = true,
      "passwordChangedAt" = now(), "failedLoginCount" = 0, "lockedUntil" = NULL, "updatedAt" = now() WHERE id = ${user.id}`;
    await issueTemporaryGrant(tx, user.id, passwordHash);
    const sessionsRevoked = await revokeAll(tx, user.id, "Password reset by an administrator");
    await recordAudit({ tx, session, action: "PASSWORD_RESET", entity: "User", entityId: user.id,
      summary: `Reset ${user.fullName}'s password and revoked ${sessionsRevoked} session(s)`, metadata: { sessionsRevoked } });
    return { userId: user.id, sessionsRevoked };
  });
}

export async function revokeSession(input, session) {
  return administer(session, "users.session.revoke", async (tx, organizationId) => {
    const [target] = await tx.rows`SELECT s.id, s."revokedAt", u."fullName" FROM "Session" s JOIN "User" u ON u.id = s."userId"
      WHERE s.id = ${input.sessionId} AND u."organizationId" = ${organizationId} FOR UPDATE OF s`;
    if (!target) throw notFound("Session");
    if (target.revokedAt) throw ruleViolation("That session has already been revoked.");
    await tx.rows`UPDATE "Session" SET "revokedAt" = now(), "revokedReason" = ${input.reason ?? "Revoked by an administrator"}
      WHERE id = ${target.id}`;
    await recordAudit({ tx, session, action: "SESSION_REVOKE", entity: "Session", entityId: target.id,
      summary: `Revoked a session for ${target.fullName}`, metadata: { reason: input.reason ?? null } });
    return { sessionId: target.id };
  });
}

export async function setRolePermissions(input, session) {
  return administer(session, "users.role.manage", async (tx, organizationId, actor) => {
    const role = await loadRole(tx, organizationId, input.roleId);
    if (role.code === SUPER_ADMIN_CODE) {
      throw ruleViolation("The super admin role always holds every permission and cannot be narrowed.");
    }
    const unknown = input.permissionCodes.filter(code => !PERMISSION_CODES.includes(code));
    if (unknown.length > 0) throw ruleViolation(`Unknown permission: ${unknown[0]}`);
    assertAuthority(actor, role);
    assertAuthority(actor, { code: role.code, permissions: input.permissionCodes });

    const before = role.permissions;
    await tx.rows`DELETE FROM "RolePermission" WHERE "roleId" = ${role.id}`;
    const granted = await tx.rows`
      WITH inserted AS (
        INSERT INTO "RolePermission" (id, "roleId", "permissionId", "grantedById")
        SELECT gen_random_uuid()::text, ${role.id}, p.id, ${actor.id} FROM "Permission" p
        WHERE p.code = ANY(${input.permissionCodes}::text[]) RETURNING "permissionId")
      SELECT p.code FROM inserted i JOIN "Permission" p ON p.id = i."permissionId" ORDER BY p.code`;
    const after = granted.map(row => row.code);
    const added = after.filter(code => !before.includes(code));
    const removed = before.filter(code => !after.includes(code));
    await recordAudit({ tx, session, action: "PERMISSION_CHANGE", entity: "Role", entityId: role.id,
      summary: `Changed ${role.name}: ${added.length} granted, ${removed.length} revoked`,
      metadata: { added, removed, total: after.length } });
    return { roleId: role.id, granted: after.length, added: added.length, removed: removed.length };
  });
}

export async function createRole(input, session) {
  return administer(session, "users.role.manage", async (tx, organizationId) => {
    const [role] = await tx.rows`
      INSERT INTO "Role" (id, "organizationId", name, code, description, "isSystem", "updatedAt")
      VALUES (gen_random_uuid()::text, ${organizationId}, ${input.name}, ${input.code}, ${input.description ?? null}, false, now())
      ON CONFLICT ("organizationId", code) DO NOTHING RETURNING *`;
    if (!role) throw conflict(`A role with code ${input.code} already exists.`);
    await recordAudit({ tx, session, action: "CREATE", entity: "Role", entityId: role.id,
      summary: `Created role ${role.name} with no permissions yet` });
    return role;
  });
}
