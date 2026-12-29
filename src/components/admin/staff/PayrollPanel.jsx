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
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate, money } from "@/lib/format";
import { decidePayrollAction, preparePayrollAction } from "@/server/actions/admin";

/* Payroll.

   A run moves DRAFT → APPROVED → PAID and never backwards. Preparing needs
   staff.payroll.manage; approving and paying needs staff.payroll.approve, so
   the person who prepares a payslip is not automatically the person who
   releases the money. The figures are decimal on the server — the preview
   below is only a preview. */

const STATUS_TONE = { DRAFT: "slate", APPROVED: "info", PAID: "ok", CANCELLED: "bad" };

const iso = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const label = (value) => String(value ?? "").toLowerCase();

function monthBounds(offset = 0) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset + 1, 0));
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

export default function PayrollPanel({ payrolls, staff, canApprove }) {
  const router = useRouter();
  const [preparing, setPreparing] = useState(false);
  const [paying, setPaying] = useState(null);
  const [approving, setApproving] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const drafts = payrolls.filter((p) => p.status === "DRAFT");
  const approved = payrolls.filter((p) => p.status === "APPROVED");
  const paidThisYear = payrolls.filter((p) => p.status === "PAID");
  const owed = approved.reduce((total, p) => total + Number(p.netPay), 0);

  function decide(payroll, decision, extra = {}) {
    startTransition(async () => {
      const result = await decidePayrollAction({ payrollId: payroll.id, decision, ...extra });
      if (result.ok) {
        pushToast({ tone: "ok", message: `${result.data.code} ${label(result.data.status)}.` });
        setApproving(null);
        setPaying(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "code",
      label: "Run",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.staffName}</span>
          <span className="block text-xs text-muted">
            {row.code} · {row.designation}
          </span>
        </div>
      ),
    },
    {
      key: "periodStart",
      label: "Period",
      sortValue: (row) => new Date(row.periodStart).getTime(),
      render: (row) => (
        <span className="text-xs">
          {fmtDate(iso(row.periodStart))} – {fmtDate(iso(row.periodEnd))}
        </span>
      ),
    },
    {
      key: "basicSalary",
      label: "Basic",
      sortValue: (row) => Number(row.basicSalary),
      render: (row) => <span className="tnum text-xs text-muted">{exactMoney(row.basicSalary)}</span>,
    },
    {
      key: "additions",
      label: "Additions",
      sortValue: (row) => Number(row.allowances) + Number(row.overtime),
      render: (row) => (
        <span className="tnum text-xs text-muted">
          {exactMoney((Number(row.allowances) + Number(row.overtime)).toFixed(2))}
        </span>
      ),
    },
    {
      key: "totalDeductions",
      label: "Deductions",
      sortValue: (row) => Number(row.deductions) + Number(row.ssfDeduction) + Number(row.taxDeduction),
      render: (row) => (
        <span className="tnum text-xs text-bad">
          {exactMoney((Number(row.deductions) + Number(row.ssfDeduction) + Number(row.taxDeduction)).toFixed(2))}
        </span>
      ),
    },
    {
      key: "netPay",
      label: "Net pay",
      sortValue: (row) => Number(row.netPay),
      render: (row) => <span className="tnum text-xs font-semibold text-ink">{exactMoney(row.netPay)}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{label(row.status)}</Badge>
          {row.paidAt && <span className="block text-caption text-faint">{fmtDate(iso(row.paidAt))}</span>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="staff.payroll.approve">
            {row.status === "DRAFT" && (
              <>
                <Button size="sm" variant="okOutline" disabled={pending} onClick={() => setApproving(row)}>
                  Approve
                </Button>
                <Button size="sm" variant="dangerOutline" disabled={pending} onClick={() => decide(row, "CANCELLED")}>
                  Cancel
                </Button>
              </>
            )}
            {row.status === "APPROVED" && (
              <Button size="sm" disabled={pending} onClick={() => setPaying(row)}>
                Mark paid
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
        <MiniStat label="Drafts" value={drafts.length} tone={drafts.length ? "warn" : "slate"} icon="glyph-FilePen" />
        <MiniStat label="Approved, unpaid" value={approved.length} tone={approved.length ? "info" : "ok"} icon="glyph-Hourglass" />
        <MiniStat label="Money committed" value={money(owed.toFixed(2), { compact: true })} tone={owed > 0 ? "warn" : "ok"} icon="glyph-CreditCard" />
        <MiniStat label="Payslips paid" value={paidThisYear.length} tone="ok" icon="glyph-CircleCheck" />
      </KpiRow>

      {!canApprove && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <Glyph className="glyph-Info mt-0.5 text-brand" />
          You can prepare payroll but not approve or release it. Approving and paying needs the payroll approval
          permission, so the same person does not both calculate and release a payment.
        </p>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="Payroll runs"
          rows={payrolls}
          columns={columns}
          searchable
          searchKeys={["code", "staffName", "staffCode", "designation", "status"]}
          searchPlaceholder="Staff, run code or status…"
          exportable
          pageSize={20}
          initialSort={{ key: "periodStart", dir: "desc" }}
          empty={
            <EmptyState icon="glyph-CreditCard" title="No payroll yet" hint="Prepare a run for a staff member and a period.">
              <Can do="staff.payroll.manage">
                <Button icon="glyph-Plus" onClick={() => setPreparing(true)}>
                  Prepare payroll
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="staff.payroll.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setPreparing(true)}>
                  Prepare payroll
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <PrepareModal
        open={preparing}
        staff={staff}
        onClose={() => setPreparing(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setPreparing(false);
          router.refresh();
        }}
      />

      <ConfirmDialog pending={pending}
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        onConfirm={() => decide(approving, "APPROVED")}
        tone="primary"
        title="Approve this payroll?"
        message={
          approving
            ? `${approving.staffName} will be approved for ${exactMoney(approving.netPay)}. After approval the figures are fixed; only the payment itself remains.`
            : ""
        }
        confirmLabel={pending ? "Working…" : "Yes, approve"}
      />

      <PayModal target={paying} onClose={() => setPaying(null)} onConfirm={decide} pending={pending} />

      <Toast toast={toast} />
    </>
  );
}

function PrepareModal({ open, staff, onClose, onDone }) {
  const { start, end } = monthBounds(-1);
  const payable = staff.filter((s) => !["RESIGNED", "TERMINATED"].includes(s.status));
  const blank = {
    staffId: "",
    periodStart: start,
    periodEnd: end,
    allowances: "",
    overtime: "",
    deductions: "",
    ssfDeduction: "",
    taxDeduction: "",
    notes: "",
  };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const chosen = payable.find((s) => s.id === form.staffId);
  const n = (v) => Number(v || 0);
  const preview = chosen
    ? n(chosen.monthlySalary) + n(form.allowances) + n(form.overtime) - n(form.deductions) - n(form.ssfDeduction) - n(form.taxDeduction)
    : 0;

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await preparePayrollAction({
        staffId: form.staffId,
        periodStart: form.periodStart,
        periodEnd: form.periodEnd,
        allowances: form.allowances || undefined,
        overtime: form.overtime || undefined,
        deductions: form.deductions || undefined,
        ssfDeduction: form.ssfDeduction || undefined,
        taxDeduction: form.taxDeduction || undefined,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm(blank);
        onDone(`${result.data.code} prepared — net ${exactMoney(result.data.netPay)}.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Prepare payroll"
      subtitle="Basic salary comes from the staff record. A period can only be run once per person."
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.staffId}>
            {pending ? "Preparing…" : "Prepare run"}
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
            ...payable.map((s) => ({ value: s.id, label: `${s.fullName} — ${exactMoney(s.monthlySalary)}` })),
          ]}
        />
      </Field>

      <FormRow cols={2}>
        <Field label="Period start" required>
          <input
            type="date"
            value={form.periodStart}
            onChange={(e) => set({ periodStart: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Period end" required>
          <input
            type="date"
            value={form.periodEnd}
            min={form.periodStart}
            onChange={(e) => set({ periodEnd: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Allowances (Rs.)">
          <Input inputMode="decimal" value={form.allowances} onChange={(e) => set({ allowances: e.target.value })} />
        </Field>
        <Field label="Overtime (Rs.)">
          <Input inputMode="decimal" value={form.overtime} onChange={(e) => set({ overtime: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={3}>
        <Field label="Other deductions">
          <Input inputMode="decimal" value={form.deductions} onChange={(e) => set({ deductions: e.target.value })} />
        </Field>
        <Field label="SSF" hint="Social Security Fund.">
          <Input inputMode="decimal" value={form.ssfDeduction} onChange={(e) => set({ ssfDeduction: e.target.value })} />
        </Field>
        <Field label="Tax">
          <Input inputMode="decimal" value={form.taxDeduction} onChange={(e) => set({ taxDeduction: e.target.value })} />
        </Field>
      </FormRow>

      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>

      {chosen && (
        <div className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2.5">
          <p className="flex items-center justify-between text-xs text-muted">
            <span>Basic</span>
            <span className="tnum text-ink">{exactMoney(chosen.monthlySalary)}</span>
          </p>
          <p className="mt-1.5 flex items-center justify-between text-sm font-semibold text-ink">
            <span>Estimated net pay</span>
            <span className="tnum">{exactMoney(preview.toFixed(2))}</span>
          </p>
          <p className="mt-1 text-caption text-faint">
            The server recalculates this from the stored salary and decimal arithmetic when the run is created.
          </p>
        </div>
      )}
    </Modal>
  );
}

function PayModal({ target, onClose, onConfirm, pending }) {
  const [paymentMode, setPaymentMode] = useState("BANK");
  const [referenceNo, setReferenceNo] = useState("");

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `Release ${exactMoney(target.netPay)} to ${target.staffName}` : ""}
      subtitle="Recording a payment cannot be undone from here."
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(target, "PAID", { paymentMode, referenceNo: referenceNo || undefined })}
            disabled={pending}
          >
            {pending ? "Recording…" : "Record payment"}
          </Button>
        </>
      }
    >
      <Field label="Paid by">
        <Select
          value={paymentMode}
          onChange={setPaymentMode}
          options={[
            { value: "BANK", label: "Bank transfer" },
            { value: "CASH", label: "Cash" },
            { value: "CHEQUE", label: "Cheque" },
            { value: "QR", label: "QR / wallet" },
            { value: "ONLINE", label: "Online transfer" },
            { value: "OTHER", label: "Other" },
          ]}
        />
      </Field>
      <Field label="Reference" hint="Cheque number, transfer reference or wallet transaction id.">
        <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
      </Field>
    </Modal>
  );
}
