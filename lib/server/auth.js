import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";
import { db } from "@/lib/db";
import { AppError, ErrorCode, forbidden, unauthenticated } from "@/lib/server/result";
import { SUPER_ADMIN_CODE } from "@/lib/server/permissions";

/* ==========================================================================
   AUTHENTICATION

   Passwords are Argon2id. Sessions are rows in the database; the cookie carries
   only a random opaque token, and only its SHA-256 is stored, so a leaked
   database dump cannot be replayed as a live session.

   Nothing here trusts the client. `getSession()` re-reads the session (and the
   user's role and permissions) on every request, so deactivating a user or
   changing a role takes effect on their very next action rather than at their
   next sign-in.
   ========================================================================== */

export const SESSION_COOKIE = "nkd_session";

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

/* Per-account lockout stops somebody guessing one password. It does nothing
   about the opposite attack: one source trying one password against every
   account it can name. That is throttled per address instead, counted from the
   audit trail so the limit is shared across every server process rather than
   living in one process's memory. */
const MAX_FAILED_PER_ADDRESS = 20;
const ADDRESS_WINDOW_MINUTES = 15;

/* Argon2id parameters. Deliberately above the library defaults for memory,
   which is the dimension that matters most against GPU cracking. */
const ARGON_OPTIONS = {
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
};

function sessionTtlMs() {
  const hours = Number(process.env.SESSION_TTL_HOURS ?? 12);
  return (Number.isFinite(hours) && hours > 0 ? hours : 12) * 60 * 60 * 1000;
}

// --------------------------------------------------------------------------
// Passwords
// --------------------------------------------------------------------------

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

// --------------------------------------------------------------------------
// Session tokens
// --------------------------------------------------------------------------

function newSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

/* Keyed with SESSION_SECRET so that database access alone is not enough to
   forge a token hash. */
function hashToken(token) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set.");
  return crypto.createHmac("sha256", secret).update(token).digest("hex");
}

async function requestContext() {
  const headerList = await headers();
  return {
    ipAddress:
      headerList.get("x-forwarded-for")?.split(",")[0]?.trim() || headerList.get("x-real-ip") || null,
    userAgent: headerList.get("user-agent")?.slice(0, 500) || null,
  };
}

// --------------------------------------------------------------------------
// Sign in / sign out
// --------------------------------------------------------------------------

/**
 * Verifies credentials and opens a session.
 * Throws AppError on any failure; never reveals whether the email exists.
 */
export async function signIn({ email, password }) {
  const normalisedEmail = String(email || "").trim().toLowerCase();
  const { ipAddress, userAgent } = await requestContext();

  if (ipAddress) {
    const since = new Date(Date.now() - ADDRESS_WINDOW_MINUTES * 60 * 1000);
    const recentFailures = await db.auditLog.count({
      where: { action: "LOGIN_FAILED", ipAddress, createdAt: { gte: since } },
    });
    if (recentFailures >= MAX_FAILED_PER_ADDRESS) {
      throw new AppError(
        ErrorCode.RATE_LIMITED,
        `Too many failed attempts from this device. Try again in ${ADDRESS_WINDOW_MINUTES} minutes.`
      );
    }
  }

  const user = await db.user.findUnique({
    where: { email: normalisedEmail },
    include: { role: true },
  });

  /* Same message for unknown email and wrong password, so the form cannot be
     used to enumerate accounts. */
  const genericFailure = new AppError(ErrorCode.UNAUTHENTICATED, "Incorrect email or password.");

  if (!user) {
    /* Spend comparable time on a dummy hash so response timing does not leak
       whether the account exists. */
    await verifyPassword(
      "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$3s0Xr0kZ4gI1r0Q0d0Q0d0Q0d0Q0d0Q0d0Q0d0Q0d0Q",
      password
    );
    /* Recorded too, or a spray across invented addresses would be invisible in
       the trail and would never reach the per-address limit. The email itself
       is not written down: it is somebody's guess, not a fact about this
       system. */
    await recordUnknownEmailFailure({ ipAddress, userAgent });
    throw genericFailure;
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    throw new AppError(
      ErrorCode.RATE_LIMITED,
      `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`
    );
  }

  const passwordOk = await verifyPassword(user.passwordHash, String(password || ""));

  if (!passwordOk) {
    const failedLoginCount = user.failedLoginCount + 1;
    const lock = failedLoginCount >= MAX_FAILED_LOGINS;
    await db.user.update({
      where: { id: user.id },
      data: {
        failedLoginCount: lock ? 0 : failedLoginCount,
        lockedUntil: lock ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) : null,
      },
    });
    await writeAuditDirect({
      organizationId: user.organizationId,
      userId: user.id,
      action: "LOGIN_FAILED",
      summary: `Failed sign-in for ${user.email}`,
      ipAddress,
      userAgent,
    });
    throw genericFailure;
  }

  /* Correct password, but the account is not permitted to sign in. This is a
     deliberate, specific message: the credentials were right, so there is
     nothing left to enumerate. */
  if (user.status !== "ACTIVE") {
    throw forbidden(
      user.status === "SUSPENDED"
        ? "This account is suspended. Contact a super admin."
        : "This account is inactive. Contact a super admin."
    );
  }

  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + sessionTtlMs());

  await db.$transaction(async (tx) => {
    await tx.session.create({
      data: { userId: user.id, tokenHash: hashToken(token), expiresAt, ipAddress, userAgent },
    });
    await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
    });
    await tx.auditLog.create({
      data: {
        organizationId: user.organizationId,
        userId: user.id,
        action: "LOGIN",
        entity: "User",
        entityId: user.id,
        summary: `${user.fullName} signed in`,
        ipAddress,
        userAgent,
      },
    });
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return { mustChangePassword: user.mustChangePassword };
}

export async function signOut() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (token) {
    const session = await db.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (session && !session.revokedAt) {
      await db.$transaction(async (tx) => {
        await tx.session.update({
          where: { id: session.id },
          data: { revokedAt: new Date(), revokedReason: "Signed out" },
        });
        await tx.auditLog.create({
          data: {
            organizationId: session.user.organizationId,
            userId: session.userId,
            action: "LOGOUT",
            entity: "Session",
            entityId: session.id,
            summary: `${session.user.fullName} signed out`,
          },
        });
      });
    }
  }

  cookieStore.delete(SESSION_COOKIE);
}

// --------------------------------------------------------------------------
// Reading the current session
// --------------------------------------------------------------------------

/**
 * The signed-in user with their role and resolved permission codes, or null.
 *
 * Wrapped in React `cache` so the many server components that ask for it during
 * one render share a single database round-trip.
 */
export const getSession = cache(async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
          organization: { select: { id: true, name: true, currency: true } },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date()) return null;
  if (session.user.status !== "ACTIVE") return null;

  const isSuperAdmin = session.user.role.code === SUPER_ADMIN_CODE;
  const permissions = new Set(session.user.role.permissions.map((rp) => rp.permission.code));

  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    user: {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      phone: session.user.phone,
      avatarId: session.user.avatarId,
      status: session.user.status,
      mustChangePassword: session.user.mustChangePassword,
      organizationId: session.user.organizationId,
      organization: session.user.organization,
      role: {
        id: session.user.role.id,
        code: session.user.role.code,
        name: session.user.role.name,
      },
    },
    isSuperAdmin,
    permissions,
  };
});

/** Touches lastActiveAt without blocking the response. Safe to fire and forget. */
export async function touchSession(sessionId) {
  try {
    await db.session.update({ where: { id: sessionId }, data: { lastActiveAt: new Date() } });
  } catch {
    /* A revoked or expired session is not worth failing a request over. */
  }
}

// --------------------------------------------------------------------------
// Guards
// --------------------------------------------------------------------------

/** The session, or throws UNAUTHENTICATED. */
export async function requireSession() {
  const session = await getSession();
  if (!session) throw unauthenticated();
  return session;
}

/** True when the session carries the permission. Super admin always passes. */
export function sessionHas(session, code) {
  if (!session) return false;
  return session.isSuperAdmin || session.permissions.has(code);
}

/**
 * The security boundary. Every sensitive read and every write must call this
 * on the server. Hiding a button in the UI is presentation, not authorisation.
 *
 * @param {string|string[]} codes  one code, or several of which any one suffices
 */
export async function requirePermission(codes) {
  const session = await requireSession();
  const list = Array.isArray(codes) ? codes : [codes];
  if (list.some((code) => sessionHas(session, code))) return session;
  throw forbidden();
}

/** Non-throwing variant, for deciding what to render. */
export async function can(codes) {
  const session = await getSession();
  const list = Array.isArray(codes) ? codes : [codes];
  return list.some((code) => sessionHas(session, code));
}

// --------------------------------------------------------------------------
// Internal
// --------------------------------------------------------------------------

/* Used during failed sign-in, where there is no session to attribute the write
   to and the caller is outside a transaction. */
/* The failure has no user and therefore no organisation of its own; this
   deployment has exactly one, and attributing the attempt to it is what makes
   it visible on the audit screen. */
async function recordUnknownEmailFailure({ ipAddress, userAgent }) {
  const organization = await db.organization.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!organization) return;
  await writeAuditDirect({
    organizationId: organization.id,
    userId: null,
    action: "LOGIN_FAILED",
    summary: "Failed sign-in for an email that does not exist here",
    ipAddress,
    userAgent,
  });
}

async function writeAuditDirect(data) {
  try {
    await db.auditLog.create({ data });
  } catch (error) {
    console.error("[audit] failed to record", error);
  }
}
