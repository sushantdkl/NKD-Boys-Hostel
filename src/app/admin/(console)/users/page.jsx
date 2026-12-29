import React from "react";
import { hostelTimeZone } from "@/server/settings/service";
import { can, requireSession, sessionHas } from "@/server/auth";
import { NoAccess } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { PERMISSIONS_BY_MODULE } from "@/server/permissions";
import { accountOptions, listAuditLog, listRolesWithPermissions, listSessions, listUsers } from "@/server/identity/accounts";
import UsersPanel from "@/components/admin/users/UsersPanel";
import RolesPanel from "@/components/admin/users/RolesPanel";
import SessionsPanel from "@/components/admin/users/SessionsPanel";
import AuditPanel from "@/components/admin/users/AuditPanel";

export const metadata = { title: "User Management" };

export default async function UsersPage({ searchParams }) {
  if (!(await can("users.user.view"))) {
    return <ModulePage href="/admin/users" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/users", params?.tab, "users");

  return (
    <ModulePage
      href="/admin/users"
      subtitle="Manage sign-in access, permissions and account activity."
      active={active}
    >
      {active === "users" && <AccountsTab />}
      {active === "roles" && <RolesTab />}
      {active === "sessions" && <SessionsTab />}
      {active === "audit" && <AuditTab />}
    </ModulePage>
  );
}

async function AccountsTab() {
  const session = await requireSession();
  const manage = sessionHas(session, "users.user.manage");
  const [users, { roles, staff }, timeZone] = await Promise.all([
    listUsers(),
    manage ? accountOptions(session) : { roles: [], staff: [] },
    hostelTimeZone(session.user.organizationId),
  ]);
  return <UsersPanel users={users} roles={roles} staff={staff} viewerId={session.user.id} timeZone={timeZone} />;
}

async function RolesTab() {
  if (!(await can("users.role.view"))) {
    return <NoAccess module="Roles & Permissions" permission="users.role.view" />;
  }
  const roles = await listRolesWithPermissions();
  return <RolesPanel roles={roles} permissionsByModule={PERMISSIONS_BY_MODULE} />;
}

async function SessionsTab() {
  if (!(await can("users.session.view"))) {
    return <NoAccess module="Active Sessions" permission="users.session.view" />;
  }
  const [session, sessions] = await Promise.all([requireSession(), listSessions()]);
  return <SessionsPanel sessions={sessions} currentUserId={session.user.id} />;
}

async function AuditTab() {
  if (!(await can("users.audit.view"))) {
    return <NoAccess module="Audit & Security" permission="users.audit.view" />;
  }
  const entries = await listAuditLog({ limit: 300 });
  return <AuditPanel entries={entries} />;
}
