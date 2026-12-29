import "./guard.mjs";
import assert from "node:assert/strict";
import { db } from "../../src/server/db/index.js";
import { deploymentScope } from "../../src/server/platform/scope.js";
import { claimTemporaryGrant, issueTemporaryGrant } from "../../src/server/platform/temporary.js";
import { limitAttempts } from "../../src/server/platform/rate-limit.js";
import { sessionHas } from "../../src/server/auth.js";
import { recordStockMovement } from "../../src/server/inventory/service.js";
import { nextNumber } from "../../src/server/numbering.js";
import { checkIn, checkOut, openVisits } from "../../src/server/visitors/service.js";

try {
  const user = await db.user.findFirstOrThrow();
  const hostel = await db.hostel.findFirstOrThrow();
  const config = { NODE_ENV: "production", HMS_HOST: "alpha.test", HMS_HOSTEL_CODE: hostel.code, HMS_ORGANIZATION_ID: user.organizationId };
  assert.equal((await deploymentScope("alpha.test:443", config)).hostelId, hostel.id);
  await assert.rejects(deploymentScope("beta.test", config), { code: "FORBIDDEN" });
  await assert.rejects(deploymentScope("alpha.test", { ...config, HMS_ORGANIZATION_ID: "beta" }), { code: "FORBIDDEN" });
  await assert.rejects(deploymentScope("alpha.test", { ...config, HMS_HOSTEL_CODE: "other" }), { code: "FORBIDDEN" });
  await assert.rejects(db.hostel.create({ data: { name: "Other", code: "OTHER", organizationId: user.organizationId } }), { code: "23505" });
  assert.equal(sessionHas({ user, isSuperAdmin: true }, "users.user.manage"), false);
  const claim = () => db.transaction(tx => claimTemporaryGrant(tx, user));
  const claims = await Promise.allSettled([claim(), claim()]);
  assert.equal(claims.filter(row => row.status === "fulfilled").length, 1);
  await issueTemporaryGrant(db, user.id, user.passwordHash + "expired");
  await db.passwordResetToken.updateMany({ where: { usedAt: null }, data: { expiresAt: new Date(0) } });
  await assert.rejects(db.transaction(tx => claimTemporaryGrant(tx, { ...user, passwordHash: user.passwordHash + "expired" })));
  await limitAttempts("probe", null, 1);
  await assert.rejects(limitAttempts("probe", null, 1), { code: "RATE_LIMITED" });
  console.log("Scope pinning, temporary access, forced password and rate limit checks passed.");

  const actor = { id: user.id, organizationId: user.organizationId, hostelId: hostel.id };
  const session = { user: actor, permissions: new Set(["notices.visitor.view", "notices.visitor.manage"]) };
  const resident = await db.resident.create({ data: { code: "GATE-A", fullName: "Visitor Test", phone: "+9779800000001" } });
  await db.stay.create({ data: { code: "GATE-STAY", residentId: resident.id, hostelId: hostel.id,
    status: "ACTIVE", admissionDate: new Date(), monthlyRent: "100.00" } });
  const input = { id: crypto.randomUUID(), fullName: "Test Guest", phone: "9800000002", residentCode: "GATE-A", purpose: "Family", verified: "on" };
  await assert.rejects(checkIn(input, { user: actor, permissions: new Set() }), { code: "FORBIDDEN" });
  await assert.rejects(checkIn({ ...input, verified: "" }, session));
  await assert.rejects(checkIn(input, { ...session, user: { ...actor, hostelId: "other" } }));
  const [visit] = await Promise.all([checkIn(input, session), checkIn(input, session)]);
  await assert.rejects(checkIn({ ...input, id: crypto.randomUUID() }, session), { code: "CONFLICT" });
  const { rows } = await openVisits(session);
  assert.equal(rows.length, 1);
  assert.ok(!("phone" in rows[0]));
  await Promise.all([checkOut(visit.id, session), checkOut(visit.id, session)]);
  assert.equal((await openVisits(session)).rows.length, 0);
  assert.equal(await db.auditLog.count({ where: { entityId: visit.id } }), 2);
  console.log("Visitor entry, duplicate, denial, data minimization, concurrent exit and audit checks passed.");

  const item = await db.stockItem.findFirstOrThrow({ where: { isActive: true } });
  const stockSession = { user: actor, permissions: new Set(["inventory.stock.manage"]) };
  const move = (type, quantity) => recordStockMovement({ stockItemId: item.id, type, quantity }, stockSession);
  await move("PURCHASE_IN", "1.001");
  const results = await Promise.allSettled([move("ISSUE_OUT", "0.601"), move("ISSUE_OUT", "0.601")]);
  assert.equal(results.filter(row => row.status === "fulfilled").length, 1);
  assert.equal((await db.stockItem.findUniqueOrThrow({ where: { id: item.id } })).quantityOnHand, "0.4");
  const history = await db.stockMovement.findMany({ where: { stockItemId: item.id } });
  assert.equal(history.length, 2);
  await assert.rejects(db.stockMovement.delete({ where: { id: history[0].id } }), { code: "23514" });
  const numbers = await Promise.all(Array.from({ length: 8 }, () => db.transaction(tx =>
    nextNumber(tx, { organizationId: user.organizationId, key: "STAFF", scope: "TEST" }))));
  assert.equal(new Set(numbers).size, 8);
  console.log("Concurrent fractional stock issue, immutable history and new-series numbering passed.");
} finally {
  await db.close();
}
