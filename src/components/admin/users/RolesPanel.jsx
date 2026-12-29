"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  SectionTitle,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { createRoleAction, setRolePermissionsAction } from "@/server/actions/admin";

/* Roles and permissions.

   Everything the console lets somebody do is a permission code checked on the
   server before the work happens. This screen edits which codes a role holds;
   it does not decide access on its own. The super admin role is fixed at
   everything — narrowing it is the fastest way to lock a hostel out of its own
   system, so the server refuses. */

export default function RolesPanel({ roles, permissionsByModule }) {
  const router = useRouter();
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [toast, pushToast] = useToast();

  const totalPermissions = Object.values(permissionsByModule).reduce((total, list) => total + list.length, 0);

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Roles" value={roles.length} tone="slate" icon="glyph-Shield" />
        <MiniStat label="Permissions available" value={totalPermissions} tone="info" icon="glyph-KeyRound" />
        <MiniStat
          label="Users assigned"
          value={roles.reduce((total, r) => total + r.userCount, 0)}
          tone="ok"
          icon="glyph-Users"
        />
      </KpiRow>

      <SectionTitle title="Roles" subtitle="A role is the only thing that grants access. Users hold exactly one.">
        <Can do="users.role.manage">
          <Toolbar>
            <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
              New role
            </Button>
          </Toolbar>
        </Can>
      </SectionTitle>

      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {roles.map((role) => (
          <Card key={role.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                  {role.name}
                  {role.isSystem && <Badge tone="slate">system</Badge>}
                  {role.isSuperAdmin && <Badge tone="violet">all permissions</Badge>}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {role.description ?? "No description."}
                </p>
              </div>
              <Can do="users.role.manage">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={role.isSuperAdmin}
                  title={role.isSuperAdmin ? "The super admin role always holds everything." : undefined}
                  onClick={() => setEditing(role)}
                >
                  Permissions
                </Button>
              </Can>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
              <span>
                <strong className="tnum text-ink">{role.isSuperAdmin ? totalPermissions : role.permissions.length}</strong>{" "}
                permission(s)
              </span>
              <span>
                <strong className="tnum text-ink">{role.userCount}</strong> user(s)
              </span>
              <span className="tnum text-faint">{role.code}</span>
            </div>
          </Card>
        ))}
      </div>

      <PermissionsModal
        role={editing}
        permissionsByModule={permissionsByModule}
        onClose={() => setEditing(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setEditing(null);
          router.refresh();
        }}
        onError={(message) => pushToast({ tone: "bad", message })}
      />

      <CreateRoleModal
        open={creating}
        onClose={() => setCreating(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

function PermissionsModal({ role, permissionsByModule, onClose, onDone, onError }) {
  const [selected, setSelected] = useState([]);
  const [loadedFor, setLoadedFor] = useState(null);
  const [pending, startTransition] = useTransition();

  if (role && loadedFor !== role.id) {
    setLoadedFor(role.id);
    setSelected(role.permissions);
  }

  const has = (code) => selected.includes(code);
  const toggle = (code) =>
    setSelected((list) => (list.includes(code) ? list.filter((c) => c !== code) : [...list, code]));

  function toggleModule(codes) {
    const all = codes.every((c) => selected.includes(c));
    setSelected((list) => (all ? list.filter((c) => !codes.includes(c)) : [...new Set([...list, ...codes])]));
  }

  function submit() {
    startTransition(async () => {
      const result = await setRolePermissionsAction({ roleId: role.id, permissionCodes: selected });
      if (result.ok) {
        onDone(
          `${role.name}: ${result.data.granted} permission(s) — ${result.data.added} granted, ${result.data.removed} revoked.`
        );
      } else onError(result.error.message);
    });
  }

  return (
    <Modal
      open={Boolean(role)}
      onClose={onClose}
      title={role ? `Permissions — ${role.name}` : ""}
      subtitle="Every one of these is enforced on the server before the work runs."
      width="max-w-3xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Saving…" : `Save ${selected.length} permission(s)`}
          </Button>
        </>
      }
    >
      {role?.userCount > 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-ink-2">
          <Glyph className="glyph-TriangleAlert mt-0.5 text-warn" />
          {role.userCount} user(s) hold this role. What you save here changes what they can do on their next request.
        </p>
      )}

      <div className="thin-scroll max-h-[55vh] space-y-3 overflow-y-auto pr-1">
        {Object.entries(permissionsByModule).map(([module, permissions]) => {
          const codes = permissions.map((p) => p.code);
          const on = codes.filter(has).length;
          return (
            <div key={module} className="rounded-lg border border-line">
              <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-2">
                <p className="text-xs font-semibold capitalize text-ink">
                  {module.replace(/_/g, " ")}
                  <span className="tnum ml-2 font-normal text-muted">
                    {on}/{codes.length}
                  </span>
                </p>
                <Button size="sm" variant="ghost" onClick={() => toggleModule(codes)}>
                  {on === codes.length ? "Clear all" : "Select all"}
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-1 p-2 sm:grid-cols-2">
                {permissions.map((permission) => (
                  <label
                    key={permission.code}
                    className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2"
                  >
                    <input
                      type="checkbox"
                      checked={has(permission.code)}
                      onChange={() => toggle(permission.code)}
                      className="mt-0.5 h-3.5 w-3.5 flex-none accent-[var(--brand)]"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs text-ink">{permission.description ?? permission.code}</span>
                      <span className="block truncate text-caption text-faint">{permission.code}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function CreateRoleModal({ open, onClose, onDone }) {
  const blank = { name: "", code: "", description: "" };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createRoleAction({ ...form, description: form.description || undefined });
      if (result.ok) {
        setForm(blank);
        onDone(`${result.data.name} created. Give it permissions next — it starts with none.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a role"
      subtitle="A new role starts with no permissions at all."
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.name.trim().length < 2 || form.code.trim().length < 2}>
            {pending ? "Creating…" : "Create role"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Name" required>
        <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Night Warden" />
      </Field>
      <Field label="Code" required hint="Short, uppercase, used internally.">
        <Input
          value={form.code}
          onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s+/g, "_") })}
          placeholder="e.g. NIGHT_WARDEN"
        />
      </Field>
      <Field label="Description">
        <Textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
    </Modal>
  );
}
