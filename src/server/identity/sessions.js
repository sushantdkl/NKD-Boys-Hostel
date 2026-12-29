import "server-only";
import { config } from "@/server/config";
import crypto from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { limitAttempts } from "@/server/platform/rate-limit";
import { claimTemporaryGrant } from "@/server/platform/temporary";
import { SUPER_ADMIN_CODE } from "@/server/permissions";
import { AppError, ErrorCode, forbidden, invalid } from "@/server/result";

/* Credential and session rules, independent of the HTTP request. auth.js
   supplies the deployment scope, request metadata and cookie. */

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;
const MAX_FAILED_PER_ADDRESS = 20;
const ADDRESS_WINDOW_MINUTES = 15;
const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

function sessionTtlMs() {
  const hours = Number(config.sessionHours);
  return (Number.isFinite(hours) && hours > 0 ? hours : 12) * 60 * 60 * 1000;
}

export async function hashPassword(plain) {
  return argonHash(plain, ARGON_OPTIONS);
}

export async function verifyPassword(hashValue, plain) {
  try {
    return await argonVerify(hashValue, plain, ARGON_OPTIONS);
  } catch {
    /* A malformed or legacy hash must read as "wrong password", never as a crash. */
    return false;
  }
}

/* Keyed with SESSION_SECRET so that database access alone is not enough to
   forge a token hash. */
export function hashToken(token) {
  return crypto.createHmac("sha256", config.sessionSecret).update(token).digest("hex");
}

/** "OPEN", "SCHEDULED" or "EXPIRED" for an access window at a given instant. */
export function accessState({ accessStartsAt, accessEndsAt }, now = new Date()) {
  if (accessStartsAt && accessStartsAt > now) return "SCHEDULED";
  if (accessEndsAt && accessEndsAt <= now) return "EXPIRED";
  return "OPEN";
}

async function writeAudit(client, { organizationId, userId = null, action, entity = null, entityId = null, summary, ipAddress = null, userAgent = null }) {
  await client.rows`
    INSERT INTO "AuditLog" (id, "organizationId", "userId", action, entity, "entityId", summary, "ipAddress", "userAgent")
    VALUES (gen_random_uuid()::text, ${organizationId}, ${userId}, ${action}, ${entity}, ${entityId}, ${summary}, ${ipAddress}, ${userAgent})`;
}

async function writeFailure(data) {
  try {
    await writeAudit(db, { ...data, action: "LOGIN_FAILED" });
  } catch (error) {
    console.error("[audit] failed to record", error?.code);
  }
}

/** Verifies credentials and opens a session. Returns the raw token once. */
export async function openSession({ email, password }, scope, { ipAddress = null, userAgent = null } = {}) {
  const normalisedEmail = String(email || "").trim().toLowerCase();
  await limitAttempts("signin", ipAddress, ipAddress ? 60 : 180);
  if (ipAddress) {
    const [{ failures }] = await db.rows`
      SELECT count(*)::int AS failures FROM "AuditLog"
      WHERE action = 'LOGIN_FAILED' AND "ipAddress" = ${ipAddress}
        AND "createdAt" >= now() - make_interval(mins => ${ADDRESS_WINDOW_MINUTES})`;
    if (failures >= MAX_FAILED_PER_ADDRESS) {
      throw new AppError(ErrorCode.RATE_LIMITED,
        `Too many failed attempts from this device. Try again in ${ADDRESS_WINDOW_MINUTES} minutes.`);
    }
  }

  const [user] = await db.rows`
    SELECT u.* FROM "User" u JOIN "Role" r ON r.id = u."roleId" AND r."organizationId" = u."organizationId"
    WHERE u.email = ${normalisedEmail} AND u."organizationId" = ${scope.organizationId}`;

  /* Same message for unknown email and wrong password, so the form cannot be
     used to enumerate accounts. */
  const genericFailure = new AppError(ErrorCode.UNAUTHENTICATED, "Incorrect email or password.");

  if (!user) {
    await verifyPassword(
      "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$3s0Xr0kZ4gI1r0Q0d0Q0d0Q0d0Q0d0Q0d0Q0d0Q0d0Q",
      password
    );
    /* The guessed email is deliberately not recorded. */
    await writeFailure({ organizationId: scope.organizationId,
      summary: "Failed sign-in for an email that does not exist here", ipAddress, userAgent });
    throw genericFailure;
  }

  const passwordOk = await verifyPassword(user.passwordHash, String(password || ""));
  if (user.lockedUntil && user.lockedUntil > new Date()) throw genericFailure;
  if (!passwordOk) {
    await db.rows`
      UPDATE "User" SET
        "lockedUntil" = CASE WHEN "failedLoginCount" + 1 >= ${MAX_FAILED_LOGINS}
          THEN now() + make_interval(mins => ${LOCKOUT_MINUTES}) ELSE NULL END,
        "failedLoginCount" = ("failedLoginCount" + 1) % ${MAX_FAILED_LOGINS},
        "updatedAt" = now()
      WHERE id = ${user.id} AND ("lockedUntil" IS NULL OR "lockedUntil" <= now())`;
    await writeFailure({ organizationId: user.organizationId, userId: user.id, summary: "Failed sign-in", ipAddress, userAgent });
    throw genericFailure;
  }

  /* The credentials were right, so a specific refusal reveals nothing new. */
  if (user.status !== "ACTIVE") {
    throw forbidden(user.status === "SUSPENDED"
      ? "This account is suspended. Contact a super admin."
      : "This account is inactive. Contact a super admin.");
  }

  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = await db.transaction(async (tx) => {
    const [current] = await tx.rows`
      SELECT id, "accessStartsAt", "accessEndsAt" FROM "User" WHERE id = ${user.id}
        AND status = 'ACTIVE' AND "passwordHash" = ${user.passwordHash}
        AND ("lockedUntil" IS NULL OR "lockedUntil" <= now()) FOR UPDATE`;
    if (!current) throw genericFailure;
    const state = accessState(current);
    if (state === "SCHEDULED") throw forbidden("Access for this account has not started yet.");
    if (state === "EXPIRED") throw forbidden("Access for this account has ended. Contact a super admin.");

    let expiry = Date.now() + (user.mustChangePassword ? Math.min(3600000, sessionTtlMs()) : sessionTtlMs());
    if (current.accessEndsAt) expiry = Math.min(expiry, current.accessEndsAt.getTime());
    if (user.mustChangePassword) await claimTemporaryGrant(tx, user);
    await tx.rows`
      INSERT INTO "Session" (id, "userId", "tokenHash", "expiresAt", "ipAddress", "userAgent")
      VALUES (gen_random_uuid()::text, ${user.id}, ${hashToken(token)}, ${new Date(expiry)}, ${ipAddress}, ${userAgent})`;
    await tx.rows`
      UPDATE "User" SET "lastLoginAt" = now(), "failedLoginCount" = 0, "lockedUntil" = NULL, "updatedAt" = now()
      WHERE id = ${user.id}`;
    await writeAudit(tx, { organizationId: user.organizationId, userId: user.id, action: "LOGIN",
      entity: "User", entityId: user.id, summary: `${user.fullName} signed in`, ipAddress, userAgent });
    return new Date(expiry);
  });

  return { token, expiresAt, mustChangePassword: user.mustChangePassword };
}

export async function closeSession(token) {
  await db.transaction(async (tx) => {
    const [closed] = await tx.rows`
      UPDATE "Session" s SET "revokedAt" = now(), "revokedReason" = 'Signed out'
      FROM "User" u WHERE u.id = s."userId" AND s."tokenHash" = ${hashToken(token)} AND s."revokedAt" IS NULL
      RETURNING s.id, u.id AS "userId", u."organizationId", u."fullName"`;
    if (!closed) return;
    await writeAudit(tx, { organizationId: closed.organizationId, userId: closed.userId, action: "LOGOUT",
      entity: "Session", entityId: closed.id, summary: `${closed.fullName} signed out` });
  });
}

/** Resolves a token against current account, window, role and grants. */
export async function resolveSession(token, scope) {
  if (!token) return null;
  const [row] = await db.rows`
    SELECT s.id AS "sessionId", s."expiresAt", u.id, u.email, u."fullName", u.phone, u."avatarId", u.status,
      u."mustChangePassword", u."organizationId", o.name AS "organizationName", o.currency,
      r.id AS "roleId", r.code AS "roleCode", r.name AS "roleName",
      ARRAY(SELECT p.code FROM "RolePermission" rp JOIN "Permission" p ON p.id = rp."permissionId"
        WHERE rp."roleId" = r.id) AS permissions
    FROM "Session" s
    JOIN "User" u ON u.id = s."userId"
    JOIN "Organization" o ON o.id = u."organizationId"
    JOIN "Role" r ON r.id = u."roleId" AND r."organizationId" = o.id
    WHERE s."tokenHash" = ${hashToken(token)} AND s."revokedAt" IS NULL AND s."expiresAt" > now()
      AND u.status = 'ACTIVE' AND o.id = ${scope.organizationId}
      AND (u."accessStartsAt" IS NULL OR u."accessStartsAt" <= now())
      AND (u."accessEndsAt" IS NULL OR u."accessEndsAt" > now())`;
  if (!row) return null;
  return {
    sessionId: row.sessionId,
    expiresAt: row.expiresAt,
    user: {
      id: row.id,
      hostelId: scope.hostelId,
      hostelName: scope.name,
      hostelPhone: scope.phone,
      email: row.email,
      fullName: row.fullName,
      phone: row.phone,
      avatarId: row.avatarId,
      status: row.status,
      mustChangePassword: row.mustChangePassword,
      organizationId: row.organizationId,
      organization: { id: row.organizationId, name: row.organizationName, currency: row.currency },
      role: { id: row.roleId, code: row.roleCode, name: row.roleName },
    },
    isSuperAdmin: row.roleCode === SUPER_ADMIN_CODE,
    permissions: new Set(row.permissions),
  };
}

export async function changeOwnPassword({ currentPassword, newPassword }, session) {
  const [user] = await db.rows`SELECT id, "fullName", "passwordHash" FROM "User" WHERE id = ${session.user.id}`;
  if (!user) throw invalid("Sign in again before changing your password.");
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw invalid("That is not your current password.", { currentPassword: ["That is not your current password."] });
  }
  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    const [current] = await tx.rows`SELECT id FROM "User" WHERE id = ${user.id}
      AND "passwordHash" = ${user.passwordHash} AND status = 'ACTIVE' FOR UPDATE`;
    if (!current) throw invalid("Sign in again before changing your password.");
    await tx.rows`UPDATE "PasswordResetToken" SET "usedAt" = now() WHERE "userId" = ${user.id} AND "usedAt" IS NULL`;
    await tx.rows`UPDATE "User" SET "passwordHash" = ${passwordHash}, "mustChangePassword" = false,
      "passwordChangedAt" = now(), "updatedAt" = now() WHERE id = ${user.id}`;
    /* A stolen session must not outlive the password it was opened with. */
    await tx.rows`UPDATE "Session" SET "revokedAt" = now(), "revokedReason" = 'Password changed'
      WHERE "userId" = ${user.id} AND id <> ${session.sessionId} AND "revokedAt" IS NULL`;
    await recordAudit({ tx, session, action: "PASSWORD_RESET", entity: "User", entityId: user.id,
      summary: `${user.fullName} changed their own password` });
  });
}
