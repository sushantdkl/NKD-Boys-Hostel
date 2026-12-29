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
  DetailList,
  Drawer,
  EmptyState,
  Field,
  FormRow,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  Select,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate, money } from "@/lib/format";
import { createStaffAction, setStaffStatusAction } from "@/server/actions/admin";

/* Staff records. A staff member is never deleted — the same reason a resident
   is never deleted. Their shifts, attendance, payroll and the jobs they worked
   have to stay readable after they leave, so leaving is a status change. */

const STATUS_TONE = {
  ACTIVE: "ok",
  ON_LEAVE: "info",
  SUSPENDED: "warn",
  RESIGNED: "slate",
  TERMINATED: "bad",
};

const STATUSES = ["ACTIVE", "ON_LEAVE", "SUSPENDED", "RESIGNED", "TERMINATED"];

const PROVINCES = ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"];

const iso = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const label = (value) => String(value ?? "").toLowerCase().replace(/_/g, " ");

export default function StaffPanel({ staff, hostels }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [toast, pushToast] = useToast();

  const active = staff.filter((s) => s.status === "ACTIVE");
  const payrollTotal = active.reduce((total, s) => total + Number(s.monthlySalary), 0);

  const columns = [
    {
      key: "fullName",
      label: "Staff",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.fullName}</span>
          <span className="block text-xs text-muted">
            {row.code} · {row.designation}
          </span>
        </div>
      ),
    },
    {
      key: "department",
      label: "Department",
      render: (row) => <span className="text-xs text-muted">{row.department ?? "—"}</span>,
    },
    {
      key: "phone",
      label: "Contact",
      render: (row) => (
        <div>
          <span className="tnum block text-xs text-ink">{row.phone}</span>
          <span className="block text-caption text-faint">{row.email ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "currentShift",
      label: "Shift",
      sortValue: (row) => row.currentShift?.name ?? "",
      render: (row) =>
        row.currentShift ? (
          <span className="text-xs">
            {row.currentShift.name}
            <span className="block text-caption text-faint tnum">
              {row.currentShift.startsAt}–{row.currentShift.endsAt}
            </span>
          </span>
        ) : (
          <span className="text-xs text-faint">No shift set</span>
        ),
    },
    {
      key: "monthlySalary",
      label: "Salary",
      sortValue: (row) => Number(row.monthlySalary),
      render: (row) => <span className="tnum text-xs">{exactMoney(row.monthlySalary)}</span>,
    },
    {
      key: "assignedWork",
      label: "Open jobs",
      sortValue: (row) => row.assignedWork,
      render: (row) =>
        row.assignedWork > 0 ? (
          <Badge tone="warn">{row.assignedWork}</Badge>
        ) : (
          <span className="text-xs text-faint">—</span>
        ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{label(row.status)}</Badge>
          {row.hasLogin && <span className="mt-1 block text-caption text-faint">Console access</span>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" onClick={() => setViewing(row)}>
            Open
          </Button>
          <Can do="staff.record.manage">
            {row.status !== "RESIGNED" && row.status !== "TERMINATED" && (
              <Button size="sm" variant="outline" onClick={() => setStatusTarget(row)}>
                Status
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
        <MiniStat label="On the payroll" value={active.length} tone="ok" icon="glyph-Contact" />
        <MiniStat
          label="On leave"
          value={staff.filter((s) => s.status === "ON_LEAVE").length}
          tone="info"
          icon="glyph-PlaneTakeoff"
        />
        <MiniStat
          label="Left"
          value={staff.filter((s) => ["RESIGNED", "TERMINATED"].includes(s.status)).length}
          tone="slate"
          icon="glyph-LogOut"
        />
        <MiniStat
          label="Monthly salary bill"
          value={money(payrollTotal.toFixed(2), { compact: true })}
          tone="violet"
          icon="glyph-CreditCard"
        />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Employee records"
          rows={staff}
          columns={columns}
          searchable
          searchKeys={["fullName", "code", "designation", "department", "phone", "email"]}
          searchPlaceholder="Name, code, job or phone…"
          exportable
          pageSize={20}
          onRowClick={(row) => setViewing(row)}
          empty={
            <EmptyState icon="glyph-Contact" title="No staff yet" hint="Add the people who run the hostel.">
              <Can do="staff.record.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add staff
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="staff.record.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add staff
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateStaffModal
        open={creating}
        hostels={hostels}
        onClose={() => setCreating(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <StaffDrawer staff={viewing} onClose={() => setViewing(null)} />

      <StatusModal
        target={statusTarget}
        onClose={() => setStatusTarget(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setStatusTarget(null);
          router.refresh();
        }}
        onError={(message) => pushToast({ tone: "bad", message })}
      />

      <Toast toast={toast} />
    </>
  );
}

function CreateStaffModal({ open, hostels, onClose, onDone }) {
  const blank = {
    hostelId: hostels[0]?.id ?? "",
    fullName: "",
    designation: "",
    department: "",
    gender: "",
    dateOfBirth: "",
    phone: "+977",
    email: "",
    identificationType: "CITIZENSHIP",
    identificationNumber: "",
    province: "",
    district: "",
    municipality: "",
    ward: "",
    tole: "",
    joinedOn: new Date().toISOString().slice(0, 10),
    monthlySalary: "",
    panNo: "",
    bankName: "",
    bankAccountNo: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    notes: "",
  };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createStaffAction(form);
      if (result.ok) {
        setForm(blank);
        onDone(`${result.data.fullName} added as ${result.data.code}.`);
      } else setError(result.error);
    });
  }

  const ready = form.fullName.trim().length > 1 && form.designation.trim().length > 1 && form.monthlySalary;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a staff member"
      subtitle="Salary is what payroll starts from each period, so get it right here."
      width="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !ready}>
            {pending ? "Saving…" : "Add staff"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <FormRow cols={2}>
        <Field label="Full name" required>
          <Input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="e.g. Kamala Shrestha" />
        </Field>
        <Field label="Designation" required>
          <Input value={form.designation} onChange={(e) => set({ designation: e.target.value })} placeholder="e.g. Warden" />
        </Field>
      </FormRow>

      <FormRow cols={3}>
        <Field label="Department">
          <Input value={form.department} onChange={(e) => set({ department: e.target.value })} placeholder="e.g. Kitchen" />
        </Field>
        <Field label="Hostel">
          <Select
            value={form.hostelId}
            onChange={(v) => set({ hostelId: v })}
            options={hostels.map((h) => ({ value: h.id, label: h.name }))}
          />
        </Field>
        <Field label="Joined on" required>
          <input
            type="date"
            value={form.joinedOn}
            onChange={(e) => set({ joinedOn: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
      </FormRow>

      <FormRow cols={3}>
        <Field label="Phone" required hint="Nepal numbers, e.g. +9779801234567">
          <Input value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        </Field>
        <Field label="Email">
          <Input value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label="Monthly salary (Rs.)" required>
          <Input
            inputMode="decimal"
            value={form.monthlySalary}
            onChange={(e) => set({ monthlySalary: e.target.value })}
            placeholder="e.g. 32000.00"
          />
        </Field>
      </FormRow>

      <FormRow cols={3}>
        <Field label="Gender">
          <Select
            value={form.gender}
            onChange={(v) => set({ gender: v })}
            options={[
              { value: "", label: "Not stated" },
              { value: "MALE", label: "Male" },
              { value: "FEMALE", label: "Female" },
              { value: "OTHER", label: "Other" },
            ]}
          />
        </Field>
        <Field label="Identification">
          <Select
            value={form.identificationType}
            onChange={(v) => set({ identificationType: v })}
            options={[
              { value: "CITIZENSHIP", label: "Citizenship" },
              { value: "PASSPORT", label: "Passport" },
              { value: "DRIVING_LICENSE", label: "Driving licence" },
              { value: "NATIONAL_ID", label: "National ID" },
              { value: "OTHER", label: "Other" },
            ]}
          />
        </Field>
        <Field label="ID number">
          <Input
            value={form.identificationNumber}
            onChange={(e) => set({ identificationNumber: e.target.value })}
          />
        </Field>
      </FormRow>

      <FormRow cols={3}>
        <Field label="Province">
          <Select
            value={form.province}
            onChange={(v) => set({ province: v })}
            options={[{ value: "", label: "Not stated" }, ...PROVINCES.map((p) => ({ value: p, label: p }))]}
          />
        </Field>
        <Field label="District">
          <Input value={form.district} onChange={(e) => set({ district: e.target.value })} />
        </Field>
        <Field label="Municipality">
          <Input value={form.municipality} onChange={(e) => set({ municipality: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={3}>
        <Field label="Ward">
          <Input value={form.ward} onChange={(e) => set({ ward: e.target.value })} placeholder="e.g. 7" />
        </Field>
        <Field label="Tole">
          <Input value={form.tole} onChange={(e) => set({ tole: e.target.value })} />
        </Field>
        <Field label="PAN" hint="Nepal PAN is 9 digits.">
          <Input value={form.panNo} onChange={(e) => set({ panNo: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Bank">
          <Input value={form.bankName} onChange={(e) => set({ bankName: e.target.value })} />
        </Field>
        <Field label="Bank account">
          <Input value={form.bankAccountNo} onChange={(e) => set({ bankAccountNo: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Emergency contact">
          <Input
            value={form.emergencyContactName}
            onChange={(e) => set({ emergencyContactName: e.target.value })}
          />
        </Field>
        <Field label="Emergency phone">
          <Input
            value={form.emergencyContactPhone}
            onChange={(e) => set({ emergencyContactPhone: e.target.value })}
          />
        </Field>
      </FormRow>

      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}

function StaffDrawer({ staff, onClose }) {
  return (
    <Drawer
      open={Boolean(staff)}
      onClose={onClose}
      title={staff?.fullName}
      subtitle={staff ? `${staff.code} · ${staff.designation}` : undefined}
      width="max-w-md"
    >
      {staff && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <Badge tone={STATUS_TONE[staff.status]}>{label(staff.status)}</Badge>
            {staff.hasLogin && <Badge tone="info">Console access</Badge>}
            {staff.assignedWork > 0 && <Badge tone="warn">{staff.assignedWork} open job(s)</Badge>}
          </div>

          <DetailList
            items={[
              { label: "Department", value: staff.department ?? "—" },
              { label: "Phone", value: staff.phone },
              { label: "Email", value: staff.email ?? "—" },
              { label: "Joined", value: fmtDate(iso(staff.joinedOn)) },
              { label: "Left", value: staff.resignedOn ? fmtDate(iso(staff.resignedOn)) : "—" },
              { label: "Monthly salary", value: exactMoney(staff.monthlySalary) },
              { label: "PAN", value: staff.panNo ?? "—" },
              { label: "Bank", value: staff.bankName ?? "—" },
              { label: "Console login", value: staff.userEmail ?? "None" },
              { label: "Payroll runs", value: String(staff.payrollCount) },
              { label: "Leave requests", value: String(staff.leaveCount) },
              {
                label: "Current shift",
                value: staff.currentShift
                  ? `${staff.currentShift.name} ${staff.currentShift.startsAt}–${staff.currentShift.endsAt}`
                  : "Not set",
              },
            ]}
          />
        </>
      )}
    </Drawer>
  );
}

function StatusModal({ target, onClose, onDone, onError }) {
  const [status, setStatus] = useState("ON_LEAVE");
  const [reason, setReason] = useState("");
  const [resignedOn, setResignedOn] = useState(new Date().toISOString().slice(0, 10));
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const leaving = ["RESIGNED", "TERMINATED"].includes(status);

  function submit() {
    startTransition(async () => {
      const result = await setStaffStatusAction({
        staffId: target.id,
        status,
        reason: reason || undefined,
        resignedOn: leaving ? resignedOn : undefined,
      });
      setConfirming(false);
      if (result.ok) onDone(`${target.fullName} is now ${label(result.data.status)}.`);
      else onError(result.error.message);
    });
  }

  return (
    <>
      <Modal
        open={Boolean(target) && !confirming}
        onClose={onClose}
        title={target ? `Change status — ${target.fullName}` : ""}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant={leaving ? "danger" : "primary"}
              onClick={() => (leaving ? setConfirming(true) : submit())}
              disabled={pending}
            >
              {pending ? "Saving…" : leaving ? "Continue" : "Save status"}
            </Button>
          </>
        }
      >
        <Field label="New status">
          <Select
            value={status}
            onChange={setStatus}
            options={STATUSES.filter((s) => s !== target?.status).map((s) => ({ value: s, label: label(s) }))}
          />
        </Field>
        {leaving && (
          <Field label="Last working day">
            <input
              type="date"
              value={resignedOn}
              onChange={(e) => setResignedOn(e.target.value)}
              className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
            />
          </Field>
        )}
        <Field label="Reason / remarks">
          <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {leaving && (
          <p className="mt-2 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
            <Glyph className="glyph-Info mt-0.5 text-brand" />
            The record stays — their attendance, payroll and completed jobs remain readable. Any console access they
            hold is switched off and their sessions end immediately.
          </p>
        )}
      </Modal>

      <ConfirmDialog pending={pending}
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={submit}
        title="End their employment?"
        message={`${target?.fullName} will be marked ${label(status)} and lose console access. Their history is kept. This cannot be undone from here.`}
        confirmLabel={pending ? "Working…" : "Yes, record it"}
      />
    </>
  );
}
