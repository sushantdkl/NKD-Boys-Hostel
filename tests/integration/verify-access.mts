import "./guard.mjs";
import assert from "node:assert/strict";
import { db } from "../../src/server/db/index.js";
import { deploymentScope } from "../../src/server/platform/scope.js";
import { changeOwnPassword, closeSession, openSession, resolveSession } from "../../src/server/identity/sessions.js";
import * as accounts from "../../src/server/identity/accounts.js";
import * as settings from "../../src/server/settings/service.js";

const HOUR = 3600000;
const temp = "Temporary-Pass-1";
const own = "Permanent-Pass-2";

try {
  const scope = await deploymentScope("localhost", { NODE_ENV: "test" });
  const [admin] = await db.rows`SELECT id, email, "roleId" FROM "User" LIMIT 1`;
  const roleId = async code => (await db.rows`SELECT id FROM "Role" WHERE code = ${code}`)[0].id;

  // FR-IAM-001: single-use temporary credential, own password, logout.
  const first = await openSession({ email: admin.email, password: process.env.SEED_ADMIN_PASSWORD }, scope);
  assert.ok(first.mustChangePassword);
  await assert.rejects(openSession({ email: admin.email, password: process.env.SEED_ADMIN_PASSWORD }, scope), { code: "UNAUTHENTICATED" });
  await changeOwnPassword({ currentPassword: process.env.SEED_ADMIN_PASSWORD, newPassword: own }, await resolveSession(first.token, scope));
  const root = await resolveSession(first.token, scope);
  assert.ok(root.isSuperAdmin && root.expiresAt instanceof Date);
  assert.equal(await resolveSession(first.token, { ...scope, organizationId: "other" }), null);
  const second = await openSession({ email: admin.email, password: own }, scope);
  await closeSession(second.token);
  assert.equal(await resolveSession(second.token, scope), null);

  const enrol = async (email, role, extra = {}) => {
    const user = await accounts.createUser({ email, fullName: email, roleId: role, temporaryPassword: temp, ...extra }, root);
    const opened = await openSession({ email, password: temp }, scope);
    await changeOwnPassword({ currentPassword: temp, newPassword: own }, await resolveSession(opened.token, scope));
    return { user, token: opened.token, session: await resolveSession(opened.token, scope) };
  };

  const desk = await enrol("desk@example.test", await roleId("RECEPTIONIST"));
  assert.ok(desk.session.permissions.size > 0);
  await assert.rejects(accounts.updateUser({ userId: admin.id, status: "INACTIVE" }, { ...desk.session, isSuperAdmin: true }), { code: "FORBIDDEN" });
  await accounts.updateUser({ userId: desk.user.id, status: "INACTIVE" }, root);
  assert.equal(await resolveSession(desk.token, scope), null);
  await assert.rejects(openSession({ email: "desk@example.test", password: own }, scope), { code: "FORBIDDEN" });
  await accounts.updateUser({ userId: desk.user.id, status: "ACTIVE" }, root);

  // Lockout after repeated failures.
  for (let i = 0; i < 5; i++) await assert.rejects(openSession({ email: "desk@example.test", password: "wrong" }, scope), { code: "UNAUTHENTICATED" });
  await assert.rejects(openSession({ email: "desk@example.test", password: own }, scope), { code: "UNAUTHENTICATED" });
  await db.rows`UPDATE "User" SET "lockedUntil" = NULL WHERE id = ${desk.user.id}`;
  console.log("FR-IAM-001 single-use credential, logout, disablement and lockout passed.");

  // FR-IAM-003: no privilege escalation through delegated administration.
  const delegated = await accounts.createRole({ name: "Delegate", code: "DELEGATE" }, root);
  await accounts.setRolePermissions({ roleId: delegated.id, permissionCodes: ["users.user.manage", "users.user.reset_password", "users.role.manage", "rooms.room.view"] }, root);
  const delegate = await enrol("delegate@example.test", delegated.id);
  await assert.rejects(accounts.updateUser({ userId: delegate.user.id, roleId: admin.roleId }, delegate.session), { code: "FORBIDDEN" });
  await assert.rejects(accounts.resetUserPassword({ userId: admin.id, temporaryPassword: temp }, delegate.session), { code: "FORBIDDEN" });
  await assert.rejects(accounts.createUser({ email: "x@example.test", fullName: "X Y", roleId: admin.roleId, temporaryPassword: temp }, delegate.session), { code: "FORBIDDEN" });
  await assert.rejects(accounts.setRolePermissions({ roleId: delegated.id, permissionCodes: ["settings.setting.manage"] }, delegate.session), { code: "FORBIDDEN" });
  assert.deepEqual((await accounts.accountOptions(delegate.session)).roles.map(r => r.id), [delegated.id]);
  await accounts.setRolePermissions({ roleId: delegated.id, permissionCodes: ["rooms.room.view"] }, root);
  assert.deepEqual([...(await resolveSession(delegate.token, scope)).permissions], ["rooms.room.view"]);
  await assert.rejects(accounts.setRolePermissions({ roleId: delegated.id, permissionCodes: [] }, delegate.session), { code: "FORBIDDEN" });
  const [grant] = await db.rows`SELECT "userId", metadata FROM "AuditLog" WHERE action = 'PERMISSION_CHANGE' AND "entityId" = ${delegated.id} ORDER BY "createdAt" DESC LIMIT 1`;
  assert.equal(grant.userId, admin.id);
  assert.ok(grant.metadata.removed.includes("users.role.manage"));
  console.log("FR-IAM-003/005 escalation denial, live revocation and grant audit passed.");

  // FR-IAM-008: access windows.
  const start = new Date(Date.now() + 24 * HOUR);
  const later = await accounts.createUser({ email: "later@example.test", fullName: "Later", roleId: delegated.id, temporaryPassword: temp, accessStartsAt: start }, root);
  await assert.rejects(openSession({ email: "later@example.test", password: temp }, scope), { code: "FORBIDDEN" });
  const [pending] = await db.rows`SELECT "expiresAt" FROM "PasswordResetToken" WHERE "userId" = ${later.id} AND "usedAt" IS NULL`;
  assert.ok(pending.expiresAt > start, "temporary credential survives until access starts");
  await assert.rejects(accounts.updateUser({ userId: later.id, accessEndsAt: new Date(start.getTime() - HOUR) }, root), { code: "VALIDATION" });
  await assert.rejects(db.rows`UPDATE "User" SET "accessEndsAt" = "accessStartsAt" WHERE id = ${later.id}`, { code: "23514" });
  await assert.rejects(accounts.updateUser({ userId: admin.id, accessEndsAt: start }, root), { code: "RULE_VIOLATION" });
  await accounts.updateUser({ userId: delegate.user.id, accessEndsAt: new Date(Date.now() + HOUR / 2) }, root);
  const bounded = await openSession({ email: "delegate@example.test", password: own }, scope);
  assert.ok(bounded.expiresAt.getTime() <= Date.now() + HOUR / 2);
  await db.rows`UPDATE "User" SET "accessEndsAt" = now() - interval '1 second' WHERE id = ${delegate.user.id}`;
  assert.equal(await resolveSession(delegate.token, scope), null);
  await assert.rejects(openSession({ email: "delegate@example.test", password: own }, scope), { code: "FORBIDDEN" });
  const listed = await accounts.listUsers();
  assert.equal(listed.find(u => u.id === later.id).accessState, "SCHEDULED");
  assert.equal(listed.find(u => u.id === delegate.user.id).accessState, "EXPIRED");
  assert.ok((await accounts.listSessions()).length && (await accounts.listAuditLog({ action: "LOGIN" })).length);
  assert.ok((await accounts.listRolesWithPermissions()).some(r => r.isSuperAdmin));

  // Two super admins demoting each other at once leave one standing.
  const peer = await enrol("peer@example.test", admin.roleId);
  const race = await Promise.allSettled([
    accounts.updateUser({ userId: peer.user.id, status: "INACTIVE" }, root),
    accounts.updateUser({ userId: admin.id, status: "INACTIVE" }, peer.session),
  ]);
  assert.equal(race.filter(r => r.status === "fulfilled").length, 1);
  await db.rows`UPDATE "User" SET status = 'ACTIVE' WHERE id = ${admin.id}`;
  console.log("FR-IAM-008 scheduled and expiring access and last-admin race passed.");

  // FR-ORG-009 / FR-CFG-001: configuration history.
  const key = "residents.noticePeriodDays";
  const [base] = await db.rows`SELECT v.new_value, v.effective_at FROM hms_setting_version v JOIN "Setting" s ON s.id = v.setting_id WHERE s.key = ${key}`;
  await new Promise(resolve => setTimeout(resolve, 5));
  await settings.updateSettings({ settings: [{ key, value: "45" }], approvalReference: "BOARD-7" }, root);
  const valueAt = async at => (await settings.settingsAsOf(at, root)).find(r => r.key === key).value;
  assert.equal(await valueAt(base.effective_at), base.new_value);
  assert.equal(await valueAt(new Date(0)), null);
  const [latest] = await settings.settingsHistory(root, 1);
  assert.equal(latest.approvalReference, "BOARD-7");
  assert.equal(await valueAt(latest.effectiveAt), "45");
  await assert.rejects(settings.updateSettings({ settings: [{ key: "billing.vatEnabled", value: "true" }, { key, value: "soon" }] }, root), { code: "VALIDATION" });
  assert.equal((await settings.settingsHistory(root, 1))[0].version, latest.version, "failed batch rolls back");
  await assert.rejects(settings.settingsHistory(desk.session), { code: "FORBIDDEN" });
  await assert.rejects(settings.exportSettings({ ...desk.session, permissions: new Set(["settings.setting.view"]) }), { code: "FORBIDDEN" });
  assert.equal((await settings.hostelInstant("2026-12-29T05:45", scope.organizationId)).toISOString(), "2026-12-29T00:00:00.000Z");
  assert.ok((await settings.exportSettings(root)).includes("BOARD-7"));
  assert.equal((await db.rows`SELECT id FROM "AuditLog" WHERE action = 'EXPORT'`).length, 1);
  await assert.rejects(db.rows`DELETE FROM hms_setting_version`, { code: "23514" });
  console.log("FR-ORG-009/FR-CFG-001 as-of reconstruction, approval reference, rollback and audited export passed.");
} finally {
  await db.close();
}
