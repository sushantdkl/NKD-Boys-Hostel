"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Field,
  FormRow,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  Select,
  SuccessPanel,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { fmtDate } from "@/lib/format";
import { formatZoned, toLocalInput } from "@/lib/zoned-time";
import { createUserAction, resetUserPasswordAction, updateUserAction } from "@/server/actions/admin";

/* Console accounts.

   Two things here are deliberate and worth not "improving" later:

   * a password set by an administrator is always temporary — the account is
     forced to change it at the next sign-in, so no administrator ends up
     knowing a password somebody keeps using;
   * resetting a password or deactivating an account revokes that user's live
     sessions immediately. A revoked password with a live cookie is not a
     revoked password.

   The last active super admin cannot be demoted or switched off. The server
   refuses it; this screen only explains why. */

const STATUS_TONE = { ACTIVE: "ok", INACTIVE: "slate", SUSPENDED: "bad" };

const iso = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const label = (value) => String(value ?? "").toLowerCase();

/* Readable but not guessable: the administrator reads it out once. */
function suggestPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return "Aa1-" + Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}

function AccessWindow({ form, set, timeZone }) {
  return (
    <FormRow cols={2}>
      <Field label="Access starts" hint={`Optional. ${timeZone} time.`}>
        <Input type="datetime-local" value={form.accessStartsAt} onChange={(e) => set({ accessStartsAt: e.target.value })} />
      </Field>
      <Field label="Access ends" hint="Optional. Sessions stop at this time.">
        <Input type="datetime-local" value={form.accessEndsAt} onChange={(e) => set({ accessEndsAt: e.target.value })} />
      </Field>
    </FormRow>
  );
}

export default function UsersPanel({ users, roles, staff, viewerId, timeZone }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const locked = users.filter((u) => u.lockedUntil);

  function setStatus(user, status) {
    startTransition(async () => {
      const result = await updateUserAction({ userId: user.id, status });
      if (result.ok) {
        pushToast({ tone: "ok", message: `${user.fullName} is now ${label(status)}.` });
        setDeactivating(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "fullName",
      label: "User",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">
            {row.fullName}
            {row.id === viewerId && <span className="ml-1.5 text-caption font-normal text-muted">(you)</span>}
          </span>
          <span className="block text-xs text-muted">{row.email}</span>
        </div>
      ),
    },
    {
      key: "roleName",
      label: "Role",
      render: (row) => (
        <div>
          <Badge tone={row.roleCode === "SUPER_ADMIN" ? "violet" : "info"}>{row.roleName}</Badge>
          {row.designation && <span className="block text-caption text-faint">{row.designation}</span>}
        </div>
      ),
    },
    {
      key: "lastLoginAt",
      label: "Last signed in",
      sortValue: (row) => (row.lastLoginAt ? new Date(row.lastLoginAt).getTime() : 0),
      render: (row) => (
        <span className="text-xs text-muted">{row.lastLoginAt ? fmtDate(iso(row.lastLoginAt)) : "Never"}</span>
      ),
    },
    {
      key: "activeSessions",
      label: "Sessions",
      sortValue: (row) => row.activeSessions,
      render: (row) =>
        row.activeSessions > 0 ? (
          <Badge tone="ok">{row.activeSessions} live</Badge>
        ) : (
          <span className="text-xs text-faint">—</span>
        ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={STATUS_TONE[row.status]}>{label(row.status)}</Badge>
          {row.lockedUntil && <Badge tone="bad">locked</Badge>}
          {row.mustChangePassword && <Badge tone="warn">must change password</Badge>}
          {row.accessState === "SCHEDULED" && <Badge tone="info">starts {formatZoned(row.accessStartsAt, timeZone)}</Badge>}
          {row.accessState === "EXPIRED" && <Badge tone="bad">access expired</Badge>}
          {row.accessState !== "EXPIRED" && row.accessEndsAt && <Badge tone="slate">until {formatZoned(row.accessEndsAt, timeZone)}</Badge>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="users.user.manage">
            <Button size="sm" variant="outline" onClick={() => setEditing(row)}>
              Edit
            </Button>
          </Can>
          <Can do="users.user.reset_password">
            <Button size="sm" variant="outline" onClick={() => setResetting(row)}>
              Reset password
            </Button>
          </Can>
          <Can do="users.user.manage">
            {row.status === "ACTIVE" ? (
              <Button size="sm" variant="dangerOutline" disabled={pending} onClick={() => setDeactivating(row)}>
                Deactivate
              </Button>
            ) : (
              <Button size="sm" variant="okOutline" disabled={pending} onClick={() => setStatus(row, "ACTIVE")}>
                Reactivate
              </Button>
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Accounts" value={users.length} tone="slate" icon="glyph-UsersRound" />
        <MiniStat label="Active" value={users.filter((u) => u.status === "ACTIVE").length} tone="ok" icon="glyph-UserCheck" />
        <MiniStat label="Locked out" value={locked.length} tone={locked.length ? "bad" : "ok"} icon="glyph-Lock" />
        <MiniStat
          label="Signed in now"
          value={users.reduce((total, u) => total + u.activeSessions, 0)}
          tone="info"
          icon="glyph-Signal"
        />
      </KpiRow>

      {locked.length > 0 && (
        <Card className="mt-4">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Glyph className="glyph-Lock text-bad" />
            <span className="text-ink">Locked after repeated failed sign-ins:</span>
            {locked.map((u) => (
              <Badge key={u.id} tone="bad">
                {u.fullName}
              </Badge>
            ))}
            <span className="text-faint">A password reset clears the lock immediately.</span>
          </p>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="User accounts"
          rows={users}
          columns={columns}
          searchable
          searchKeys={["fullName", "email", "roleName", "staffCode"]}
          searchPlaceholder="Name, email or role…"
          exportable
          pageSize={20}
          empty={<EmptyState icon="glyph-UsersRound" title="No accounts" hint="Every console user needs their own account." />}
          actions={
            <Toolbar>
              <Can do="users.user.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add user
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateUserModal
        open={creating}
        roles={roles}
        staff={staff}
        timeZone={timeZone}
        onClose={() => setCreating(false)}
        onDone={() => {
          setCreating(false);
          router.refresh();
        }}
      />

      <EditUserModal
        target={editing}
        timeZone={timeZone}
        roles={roles}
        onClose={() => setEditing(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setEditing(null);
          router.refresh();
        }}
        onError={(message) => pushToast({ tone: "bad", message })}
      />

      <ResetPasswordModal
        target={resetting}
        onClose={() => setResetting(null)}
        onDone={() => {
          setResetting(null);
          router.refresh();
        }}
      />

      <ConfirmDialog pending={pending}
        open={Boolean(deactivating)}
        onClose={() => setDeactivating(null)}
        onConfirm={() => setStatus(deactivating, "INACTIVE")}
        title="Switch off this account?"
        message={
          deactivating
            ? `${deactivating.fullName} will be signed out everywhere immediately and will not be able to sign back in. Their history stays.`
            : ""
        }
        confirmLabel={pending ? "Working…" : "Yes, deactivate"}
      />

      <Toast toast={toast} />
    </>
  );
}

function CreateUserModal({ open, roles, staff, timeZone, onClose, onDone }) {
  const blank = { email: "", fullName: "", phone: "", roleId: "", temporaryPassword: suggestPassword(), staffId: "", accessStartsAt: "", accessEndsAt: "" };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));



  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createUserAction({
        ...form,
        phone: form.phone || undefined,
        staffId: form.staffId || undefined,
      });
      if (result.ok) setCreated({ ...result.data, password: form.temporaryPassword, scheduled: Boolean(form.accessStartsAt) });
      else setError(result.error);
    });
  }

  function close() {
    setCreated(null);
    setForm({ ...blank, temporaryPassword: suggestPassword() });
    onClose();
  }

  if (created) {
    return (
      <Modal
        open={open}
        onClose={() => {
          onDone();
          close();
        }}
        title="Account created"
        width="max-w-sm"
        footer={
          <Button
            onClick={() => {
              onDone();
              close();
            }}
          >
            Done
          </Button>
        }
      >
        <SuccessPanel
          title={created.scheduled ? `${created.fullName} can sign in once access starts` : `${created.fullName} can sign in`}
          message={"Read this password out now — it is not stored anywhere you can look it up again, and they must change it the first time they sign in." + (created.scheduled ? " It works once, until one hour after access starts." : " It works once within one hour.")}
        >
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-3 text-left">
            <p className="text-caption font-semibold tracking-normal text-muted">Email</p>
            <p className="text-sm font-medium text-ink">{created.email}</p>
            <p className="mt-2.5 text-caption font-semibold tracking-normal text-muted">
              Temporary password
            </p>
            <p className="tnum select-all text-base font-bold text-ink">{created.password}</p>
          </div>
        </SuccessPanel>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add a console user"
      subtitle="The password you set here is temporary; they will be asked to change it."
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.email || !form.fullName || !form.roleId}>
            {pending ? "Creating…" : "Create account"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <FormRow cols={2}>
        <Field label="Full name" required>
          <Input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} />
        </Field>
        <Field label="Email" required>
          <Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Phone">
          <Input value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="+9779801234567" />
        </Field>
        <Field label="Role" required hint="What they can do is decided entirely by this role.">
          <Select
            value={form.roleId}
            onChange={(v) => set({ roleId: v })}
            options={[{ value: "", label: "Choose a role…" }, ...roles.map((r) => ({ value: r.id, label: r.name }))]}
          />
        </Field>
      </FormRow>

      <Field label="Link to a staff record" hint="Optional; ties the account to an employee.">
        <Select
          value={form.staffId}
          onChange={(v) => set({ staffId: v })}
          options={[
            { value: "", label: "Not linked" },
            ...staff.map((s) => ({ value: s.id, label: `${s.fullName} — ${s.designation}` })),
          ]}
        />
      </Field>

      <AccessWindow form={form} set={set} timeZone={timeZone} />

      <Field label="Temporary password" required hint="At least 10 characters.">
        <div className="flex gap-2">
          <Input value={form.temporaryPassword} onChange={(e) => set({ temporaryPassword: e.target.value })} />
          <Button variant="outline" icon="glyph-RefreshCw" onClick={() => set({ temporaryPassword: suggestPassword() })}>
            New
          </Button>
        </div>
      </Field>
    </Modal>
  );
}

function EditUserModal({ target, roles, timeZone, onClose, onDone, onError }) {
  const [form, setForm] = useState({ fullName: "", phone: "", roleId: "", status: "ACTIVE", accessStartsAt: "", accessEndsAt: "" });
  const [loadedFor, setLoadedFor] = useState(null);
  const [pending, startTransition] = useTransition();

  /* Derive from the target rather than syncing in an effect. */
  if (target && loadedFor !== target.id) {
    setLoadedFor(target.id);
    setForm({
      fullName: target.fullName,
      phone: target.phone ?? "",
      roleId: target.roleId,
      status: target.status,
      accessStartsAt: toLocalInput(target.accessStartsAt, timeZone),
      accessEndsAt: toLocalInput(target.accessEndsAt, timeZone),
    });
  }
  /* Send only edited bounds so untouched values keep their exact instant. */
  const bound = (key) => (form[key] === toLocalInput(target[key], timeZone) ? undefined : form[key]);
  const close = () => {
    setLoadedFor(null);
    onClose();
  };

  function submit() {
    startTransition(async () => {
      const result = await updateUserAction({
        userId: target.id,
        fullName: form.fullName,
        phone: form.phone || undefined,
        roleId: form.roleId,
        status: form.status,
        accessStartsAt: bound("accessStartsAt"),
        accessEndsAt: bound("accessEndsAt"),
      });
      if (result.ok) setLoadedFor(null);
      if (result.ok) onDone(`${form.fullName} updated — ${result.data.roleName}, ${label(result.data.status)}.`);
      else onError(result.error.message);
    });
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={close}
      title={target ? `Edit ${target.fullName}` : ""}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </>
      }
    >
      <Field label="Full name">
        <Input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
      </Field>
      <Field label="Phone">
        <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
      </Field>
      <FormRow cols={2}>
        <Field label="Role">
          <Select
            value={form.roleId}
            onChange={(v) => setForm((f) => ({ ...f, roleId: v }))}
            options={roles.map((r) => ({ value: r.id, label: r.name }))}
          />
        </Field>
        <Field label="Status">
          <Select
            value={form.status}
            onChange={(v) => setForm((f) => ({ ...f, status: v }))}
            options={["ACTIVE", "INACTIVE", "SUSPENDED"].map((s) => ({ value: s, label: label(s) }))}
          />
        </Field>
      </FormRow>
      <AccessWindow form={form} set={(patch) => setForm((f) => ({ ...f, ...patch }))} timeZone={timeZone} />
      <p className="mt-2 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        Changing a role takes effect on their next request. Anything other than active also ends their live sessions.
      </p>
    </Modal>
  );
}

function ResetPasswordModal({ target, onClose, onDone }) {
  const [password, setPassword] = useState(suggestPassword());
  const [done, setDone] = useState(null);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await resetUserPasswordAction({ userId: target.id, temporaryPassword: password });
      if (result.ok) setDone({ ...result.data, password });
      else setError(result.error);
    });
  }

  function close() {
    if (done) onDone();
    setDone(null);
    setError(null);
    setPassword(suggestPassword());
    onClose();
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={close}
      title={target ? `Reset password — ${target.fullName}` : ""}
      width="max-w-sm"
      footer={
        done ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="outline" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button variant="danger" onClick={submit} disabled={pending || password.length < 10}>
              {pending ? "Resetting…" : "Reset password"}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <SuccessPanel
          title="Password reset"
          message={`${done.sessionsRevoked} live session(s) were ended. Share privately. Valid for one sign-in within one hour.`}
        >
          <p className="tnum select-all rounded-lg border border-line bg-surface-2 px-3 py-3 text-base font-bold text-ink">
            {done.password}
          </p>
        </SuccessPanel>
      ) : (
        <>
          {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
          <Field label="New temporary password" hint="At least 10 characters. Single sign-in within one hour. A password change is required.">
            <div className="flex gap-2">
              <Input value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button variant="outline" icon="glyph-RefreshCw" onClick={() => setPassword(suggestPassword())}>
                New
              </Button>
            </div>
          </Field>
          <p className="mt-2 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-ink-2">
            <Glyph className="glyph-TriangleAlert mt-0.5 text-warn" />
            This signs them out of every device straight away.
          </p>
        </>
      )}
    </Modal>
  );
}
