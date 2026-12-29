"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  FormRow,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  SectionTitle,
  Select,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { fmtDate } from "@/lib/format";
import {
  decideStaffLeaveAction,
  recordStaffAttendanceAction,
  requestStaffLeaveAction,
} from "@/server/actions/admin";

/* Staff attendance and leave.

   Staff attendance is a day sheet, one row per person per day, corrected in
   place — unlike resident attendance, which is an append-only event log
   because it decides money and safety. A staff day sheet decides payroll days,
   and payroll snapshots those counts when it is prepared, so a later
   correction cannot silently change a payslip already approved. */

const ATTENDANCE_TONE = {
  PRESENT: "ok",
  ABSENT: "bad",
  HALF_DAY: "warn",
  ON_LEAVE: "info",
  HOLIDAY: "slate",
  WEEKLY_OFF: "slate",
};

const LEAVE_TONE = {
  REQUESTED: "warn",
  APPROVED: "ok",
  REJECTED: "bad",
  CANCELLED: "slate",
  IN_PROGRESS: "info",
  COMPLETED: "slate",
  OVERDUE: "bad",
};

const STATUSES = ["PRESENT", "ABSENT", "HALF_DAY", "ON_LEAVE", "HOLIDAY", "WEEKLY_OFF"];

const iso = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const label = (value) => String(value ?? "").toLowerCase().replace(/_/g, " ");

export default function StaffAttendancePanel({ attendance, leaves, staff }) {
  const router = useRouter();
  const [marking, setMarking] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [deciding, setDeciding] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const today = new Date().toISOString().slice(0, 10);
  const todays = useMemo(() => attendance.filter((a) => iso(a.date) === today), [attendance, today]);
  const activeStaff = staff.filter((s) => !["RESIGNED", "TERMINATED"].includes(s.status));
  const unmarked = activeStaff.filter((s) => !todays.some((a) => a.staffId === s.id));
  const pendingLeave = leaves.filter((l) => l.status === "REQUESTED");

  function decide(leave, decision) {
    startTransition(async () => {
      const result = await decideStaffLeaveAction({ staffLeaveId: leave.id, decision });
      if (result.ok) {
        pushToast({ tone: decision === "APPROVED" ? "ok" : "bad", message: `Leave ${decision.toLowerCase()}.` });
        setDeciding(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const attendanceColumns = [
    {
      key: "date",
      label: "Date",
      sortValue: (row) => new Date(row.date).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(iso(row.date))}</span>,
    },
    {
      key: "staffName",
      label: "Staff",
      render: (row) => (
        <div>
          <span className="text-xs font-semibold text-ink">{row.staffName}</span>
          <span className="block text-caption text-muted">
            {row.staffCode} · {row.designation}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <Badge tone={ATTENDANCE_TONE[row.status]}>{label(row.status)}</Badge>,
    },
    {
      key: "minutesWorked",
      label: "Hours",
      sortValue: (row) => row.minutesWorked ?? 0,
      render: (row) => (
        <span className="tnum text-xs text-muted">
          {row.minutesWorked ? `${(row.minutesWorked / 60).toFixed(1)} h` : "—"}
        </span>
      ),
    },
    {
      key: "remarks",
      label: "Remarks",
      render: (row) => <span className="text-xs text-muted">{row.remarks ?? "—"}</span>,
    },
  ];

  const leaveColumns = [
    {
      key: "staffName",
      label: "Staff",
      render: (row) => (
        <div>
          <span className="text-xs font-semibold text-ink">{row.staffName}</span>
          <span className="block text-caption text-muted">
            {row.staffCode} · {row.designation}
          </span>
        </div>
      ),
    },
    {
      key: "leaveType",
      label: "Type",
      render: (row) => (
        <div>
          <span className="text-xs text-ink">{row.leaveType}</span>
          <span className="block text-caption text-faint">{row.isPaid ? "Paid" : "Unpaid"}</span>
        </div>
      ),
    },
    {
      key: "fromDate",
      label: "Dates",
      sortValue: (row) => new Date(row.fromDate).getTime(),
      render: (row) => (
        <span className="text-xs">
          {fmtDate(iso(row.fromDate))} – {fmtDate(iso(row.toDate))}
          <span className="tnum block text-caption text-faint">{Number(row.days)} day(s)</span>
        </span>
      ),
    },
    {
      key: "reason",
      label: "Reason",
      render: (row) => <span className="block max-w-[220px] truncate text-xs text-muted">{row.reason}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={LEAVE_TONE[row.status]}>{label(row.status)}</Badge>
          {row.decidedByName && <span className="block text-caption text-faint">by {row.decidedByName}</span>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) =>
        row.status === "REQUESTED" ? (
          <div className="flex justify-end gap-1.5">
            <Can do="staff.leave.decide">
              <Button size="sm" variant="okOutline" disabled={pending} onClick={() => decide(row, "APPROVED")}>
                Approve
              </Button>
              <Button size="sm" variant="dangerOutline" disabled={pending} onClick={() => setDeciding(row)}>
                Reject
              </Button>
            </Can>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Marked today" value={`${todays.length}/${activeStaff.length}`} tone={unmarked.length ? "warn" : "ok"} icon="glyph-ClipboardCheck" />
        <MiniStat label="Absent today" value={todays.filter((a) => a.status === "ABSENT").length} tone="bad" icon="glyph-UserX" />
        <MiniStat label="Leave awaiting a decision" value={pendingLeave.length} tone={pendingLeave.length ? "warn" : "ok"} icon="glyph-Hourglass" />
        <MiniStat label="Approved leave" value={leaves.filter((l) => l.status === "APPROVED").length} tone="info" icon="glyph-PlaneTakeoff" />
      </KpiRow>

      {unmarked.length > 0 && (
        <Card className="mt-4">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Glyph className="glyph-TriangleAlert text-warn" />
            <span className="text-ink">Not marked today:</span>
            {unmarked.slice(0, 12).map((s) => (
              <Badge key={s.id} tone="warn">
                {s.fullName}
              </Badge>
            ))}
            {unmarked.length > 12 && <span className="text-faint">+{unmarked.length - 12} more</span>}
          </p>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="Attendance (last 30 days)"
          rows={attendance}
          columns={attendanceColumns}
          searchable
          searchKeys={["staffName", "staffCode", "designation", "status"]}
          searchPlaceholder="Staff or status…"
          exportable
          pageSize={15}
          initialSort={{ key: "date", dir: "desc" }}
          empty={
            <EmptyState icon="glyph-ClipboardCheck" title="Nothing marked yet" hint="Mark today's attendance to start the record.">
              <Can do="staff.attendance.manage">
                <Button icon="glyph-Check" onClick={() => setMarking(true)}>
                  Mark attendance
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="staff.attendance.manage">
                <Button size="sm" icon="glyph-Check" onClick={() => setMarking(true)}>
                  Mark attendance
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <SectionTitle title="Leave" subtitle="Approving leave also puts the staff member on leave in their record." />

      <Card padded={false} className="mt-3">
        <DataTable
          title="Leave requests"
          rows={leaves}
          columns={leaveColumns}
          searchable
          searchKeys={["staffName", "staffCode", "leaveType", "status"]}
          searchPlaceholder="Staff, type or status…"
          exportable
          pageSize={15}
          empty={
            <EmptyState icon="glyph-PlaneTakeoff" title="No leave requests" hint="Record leave on a staff member's behalf.">
              <Can do="staff.record.manage">
                <Button icon="glyph-Plus" onClick={() => setRequesting(true)}>
                  Record leave
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="staff.record.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setRequesting(true)}>
                  Record leave
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <MarkAttendanceModal
        open={marking}
        staff={activeStaff}
        onClose={() => setMarking(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setMarking(false);
          router.refresh();
        }}
      />

      <LeaveModal
        open={requesting}
        staff={activeStaff}
        onClose={() => setRequesting(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setRequesting(false);
          router.refresh();
        }}
      />

      <RejectModal target={deciding} onClose={() => setDeciding(null)} onDone={(message) => {
        pushToast({ tone: "bad", message });
        setDeciding(null);
        router.refresh();
      }} onError={(message) => pushToast({ tone: "bad", message })} />

      <Toast toast={toast} />
    </>
  );
}

function MarkAttendanceModal({ open, staff, onClose, onDone }) {
  const [form, setForm] = useState({
    staffId: "",
    date: new Date().toISOString().slice(0, 10),
    status: "PRESENT",
    minutesWorked: "",
    remarks: "",
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await recordStaffAttendanceAction({
        staffId: form.staffId,
        date: form.date,
        status: form.status,
        minutesWorked: form.minutesWorked || undefined,
        remarks: form.remarks || undefined,
      });
      if (result.ok) {
        setForm({ ...form, staffId: "", minutesWorked: "", remarks: "" });
        onDone("Attendance recorded.");
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mark attendance"
      subtitle="Marking the same person and day again corrects that day rather than adding a second row."
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.staffId}>
            {pending ? "Saving…" : "Record"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <Field label="Staff" required>
        <Select
          value={form.staffId}
          onChange={(v) => set({ staffId: v })}
          options={[
            { value: "", label: "Choose a staff member…" },
            ...staff.map((s) => ({ value: s.id, label: `${s.fullName} — ${s.designation}` })),
          ]}
        />
      </Field>

      <FormRow cols={2}>
        <Field label="Date" required>
          <input
            type="date"
            value={form.date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => set({ date: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Status" required>
          <Select
            value={form.status}
            onChange={(v) => set({ status: v })}
            options={STATUSES.map((s) => ({ value: s, label: label(s) }))}
          />
        </Field>
      </FormRow>

      <Field label="Minutes worked" hint="Optional; used for overtime and part-days.">
        <Input inputMode="numeric" value={form.minutesWorked} onChange={(e) => set({ minutesWorked: e.target.value })} />
      </Field>

      <Field label="Remarks">
        <Textarea rows={2} value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} />
      </Field>
    </Modal>
  );
}

function LeaveModal({ open, staff, onClose, onDone }) {
  const today = new Date().toISOString().slice(0, 10);
  const blank = { staffId: "", leaveType: "Annual", reason: "", fromDate: today, toDate: today, isPaid: true };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await requestStaffLeaveAction(form);
      if (result.ok) {
        setForm(blank);
        onDone(`Leave recorded (${Number(result.data.days)} day(s)) and is awaiting a decision.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record a leave request"
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.staffId || form.reason.trim().length < 3}>
            {pending ? "Saving…" : "Record request"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <Field label="Staff" required>
        <Select
          value={form.staffId}
          onChange={(v) => set({ staffId: v })}
          options={[
            { value: "", label: "Choose a staff member…" },
            ...staff.map((s) => ({ value: s.id, label: `${s.fullName} — ${s.designation}` })),
          ]}
        />
      </Field>

      <FormRow cols={2}>
        <Field label="Type" required>
          <Select
            value={form.leaveType}
            onChange={(v) => set({ leaveType: v })}
            options={["Annual", "Sick", "Casual", "Unpaid", "Bereavement", "Festival"].map((t) => ({ value: t, label: t }))}
          />
        </Field>
        <Field label="Paid?">
          <Select
            value={form.isPaid ? "yes" : "no"}
            onChange={(v) => set({ isPaid: v === "yes" })}
            options={[
              { value: "yes", label: "Paid leave" },
              { value: "no", label: "Unpaid" },
            ]}
          />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="From" required>
          <input
            type="date"
            value={form.fromDate}
            onChange={(e) => set({ fromDate: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="To" required>
          <input
            type="date"
            value={form.toDate}
            min={form.fromDate}
            onChange={(e) => set({ toDate: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
      </FormRow>

      <Field label="Reason" required>
        <Textarea rows={2} value={form.reason} onChange={(e) => set({ reason: e.target.value })} />
      </Field>
    </Modal>
  );
}

function RejectModal({ target, onClose, onDone, onError }) {
  const [remarks, setRemarks] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    startTransition(async () => {
      const result = await decideStaffLeaveAction({
        staffLeaveId: target.id,
        decision: "REJECTED",
        decisionRemarks: remarks || undefined,
      });
      if (result.ok) onDone(`Leave rejected for ${target.staffName}.`);
      else onError(result.error.message);
    });
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `Reject leave — ${target.staffName}` : ""}
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="danger" onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Reject leave"}
          </Button>
        </>
      }
    >
      <Field label="Why?" hint="The staff member sees this on their record.">
        <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </Field>
    </Modal>
  );
}
