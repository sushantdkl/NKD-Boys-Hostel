import React from "react";
import { can, requireSession } from "@/lib/server/auth";
import { NoAccess } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { PERMISSIONS_BY_MODULE } from "@/lib/server/permissions";
import {
  listAuditLog,
  listRolesWithPermissions,
  listSessions,
  listStaff,
  listUsers,
} from "@/lib/server/admin/service";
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
      subtitle="Who can sign in, what their role lets them do, which devices are live, and a record of everything that was done."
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
  const [session, users, roles, staff] = await Promise.all([
    requireSession(),
    listUsers(),
    listRolesWithPermissions(),
    listStaff(),
  ]);
  return <UsersPanel users={users} roles={roles} staff={staff} viewerId={session.user.id} />;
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
