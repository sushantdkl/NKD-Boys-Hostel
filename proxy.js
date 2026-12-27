import { NextResponse } from "next/server";

/* ==========================================================================
   EDGE PROXY

   Next 16 renamed the middleware convention to `proxy`. It runs on the edge
   runtime, where Prisma cannot, so this is only a cheap first pass: it bounces
   requests carrying no session cookie at all, sparing the server from
   rendering a console shell nobody may see.

   It is NOT the security boundary. A forged or expired cookie sails straight
   through here. The real check is `requireSession()` in the console layout,
   and `requirePermission()` on every sensitive read and write.

   The one subtlety worth knowing: this file can only see whether a cookie
   EXISTS, never whether it is valid. That asymmetry is what `?expired=` below
   exists to resolve.
   ========================================================================== */

const SESSION_COOKIE = "nkd_session";

/** Console routes reachable without a session. */
const PUBLIC_ADMIN_ROUTES = new Set(["/admin/login", "/admin/forgot-password"]);

/**
 * Set by the console layout when it resolves a cookie to no valid session.
 *
 * Without it these two rules deadlock: the layout sends an invalid-but-present
 * cookie to /admin/login, and this proxy sees a cookie and sends it straight
 * back to /admin. The browser gives up with ERR_TOO_MANY_REDIRECTS and the user
 * cannot even reach the form that would fix it. Any expired session, revoked
 * session or reset database would lock someone out completely.
 */
const EXPIRED_FLAG = "expired";

export default function proxy(request) {
  const { pathname, search, searchParams } = request.nextUrl;
  const hasCookie = Boolean(request.cookies.get(SESSION_COOKIE));

  if (PUBLIC_ADMIN_ROUTES.has(pathname)) {
    /* Already signed in? Skip the form - unless the layout just told us the
       cookie is stale, in which case the form is exactly where they belong. */
    if (hasCookie && !searchParams.has(EXPIRED_FLAG)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  if (!hasCookie) {
    const loginUrl = new URL("/admin/login", request.url);
    /* Remember where they were headed, so sign-in can return them there. */
    if (pathname !== "/admin") loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
