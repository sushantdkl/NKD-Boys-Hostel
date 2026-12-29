import { attention } from "@/server/attention";
import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/server/auth";
import ConsoleShell from "@/components/admin/ConsoleShell";

/* The console's security boundary for reads.
 *
 * Middleware only checks that a cookie exists; this is where the session is
 * actually resolved against the database, so a forged, expired or revoked
 * cookie is rejected here. Individual writes additionally call
 * `requirePermission()` in their own server action.
 *
 * The shell itself is a client component (it owns the mobile nav open/closed
 * state), so the session is resolved here on the server and passed down as
 * plain data. `permissions` is a Set on the server; it crosses to the client
 * as an array. */
export default async function ConsoleLayout({ children }) {
  const session = await getSession();

  /* `expired` tells the edge proxy that the cookie it can see is stale, so it
     lets the request through to the login form instead of bouncing it back
     here. Without that flag the two rules redirect at each other forever. */
  if (!session) redirect("/admin/login?expired=1");

  /* A seeded or admin-reset password must be changed before the console opens.
     The change-password route lives outside this layout so it stays reachable. */
  if (session.user.mustChangePassword) redirect("/admin/change-password");

  const viewer = {
    id: session.user.id,
    fullName: session.user.fullName,
    email: session.user.email,
    hostelName: session.user.hostelName,
    hostelPhone: session.user.hostelPhone,
    businessDate: new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kathmandu", dateStyle: "medium" }).format(new Date()),
    roleName: session.user.role.name,
    roleCode: session.user.role.code,
    isSuperAdmin: session.isSuperAdmin,
    permissions: [...session.permissions],
  };

  return (
    <Suspense fallback={<div className="adm-shell" data-scope="admin" />}>
      <ConsoleShell viewer={viewer} alerts={(await attention()).filter(item => item.count > 0)}>{children}</ConsoleShell>
    </Suspense>
  );
}
