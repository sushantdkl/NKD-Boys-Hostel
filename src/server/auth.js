import "server-only";
import { config } from "@/server/config";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { db } from "@/server/db";
import { forbidden, unauthenticated } from "@/server/result";
import { requestScope } from "./platform/scope.js";
import { clientAddress } from "./platform/rate-limit.js";
import { closeSession, openSession, resolveSession } from "./identity/sessions.js";

/* ==========================================================================
   AUTHENTICATION

   Passwords are Argon2id. Sessions are rows in the database; the cookie carries
   only a random opaque token, and only its keyed digest is stored.

   `getSession()` re-reads the session, account, access window, role and
   permissions on every request, so a change takes effect immediately.
   The rules themselves live in identity/sessions.js.
   ========================================================================== */

export { hashPassword, verifyPassword } from "./identity/sessions.js";

export const SESSION_COOKIE = "nkd_session";

/** Verifies credentials and opens a session. Throws AppError on any failure. */
export async function signIn({ email, password }) {
  const headerList = await headers();
  const context = {
    ipAddress: clientAddress(headerList),
    userAgent: headerList.get("user-agent")?.slice(0, 500) || null,
  };
  const { token, expiresAt, mustChangePassword } = await openSession({ email, password }, await requestScope(), context);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    path: "/",
    expires: expiresAt,
  });
  return { mustChangePassword };
}

export async function signOut() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await requestScope();
    await closeSession(token);
  }
  cookieStore.delete(SESSION_COOKIE);
}

/** The signed-in user with their role and resolved permission codes, or null. */
export const getSession = cache(async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return resolveSession(token, await requestScope());
});

/** Touches lastActiveAt without blocking the response. Safe to fire and forget. */
export async function touchSession(sessionId) {
  try {
    await db.rows`UPDATE "Session" SET "lastActiveAt" = now() WHERE id = ${sessionId}`;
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
  if (!session || session.user?.mustChangePassword) return false;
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
