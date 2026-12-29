"use client";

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
import { createExpenseAction, decideExpenseAction, payExpenseAction } from "@/server/actions/accounts";

/* Expenses follow record -> approve -> pay. Paying skips no step: an expense
   that was never approved cannot be paid, which is the whole point of having
   the two roles separated. */

const STATUS_TONE = {
  DRAFT: "slate",
  PENDING_APPROVAL: "warn",
  APPROVED: "info",
  PAID: "ok",
  REJECTED: "bad",
};

const CATEGORIES = [
  "Groceries",
  "Fuel",
  "Utilities",
  "Salaries",
  "Maintenance",
  "Cleaning",
  "Laundry",
  "Internet",
  "Rent",
  "Transport",
  "Office",
  "Other",
];

const MODES = [
  { value: "CASH", label: "Cash" },
  { value: "BANK", label: "Bank transfer" },
  { value: "QR", label: "QR / wallet" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "CARD", label: "Card" },
  { value: "ONLINE", label: "Online" },
  { value: "OTHER", label: "Other" },
];

export default function ExpensesPanel({ expenses, vendors }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState(null);
  const [approving, setApproving] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const awaiting = expenses.filter((e) => e.status === "PENDING_APPROVAL");
  const approved = expenses.filter((e) => e.status === "APPROVED");
  const paidTotal = expenses.filter((e) => e.status === "PAID").reduce((t, e) => t + Number(e.totalAmount), 0);
  const unpaidTotal = approved.reduce((t, e) => t + Number(e.totalAmount), 0);

  function decide(expense, decision) {
    startTransition(async () => {
      const result = await decideExpenseAction({ expenseId: expense.id, decision });
      if (result.ok) {
        pushToast({ tone: decision === "APPROVED" ? "ok" : "bad", message: `Expense ${decision.toLowerCase()}.` });
        setApproving(null);
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  const columns = [
    {
      key: "code",
      label: "Expense",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.code}</span>
          <span className="block max-w-[220px] truncate text-xs text-muted">{row.description}</span>
        </div>
      ),
    },
    { key: "category", label: "Category", render: (row) => <Badge tone="slate">{row.category}</Badge> },
    { key: "vendorName", label: "Vendor", render: (row) => <span className="text-xs">{row.vendorName}</span> },
    {
      key: "expenseDate",
      label: "Date",
      sortValue: (row) => new Date(row.expenseDate).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(toIso(row.expenseDate))}</span>,
    },
    {
      key: "totalAmount",
      label: "Amount",
      sortValue: (row) => Number(row.totalAmount),
      render: (row) => (
        <div className="text-right">
          <span className="tnum block text-xs font-semibold text-ink">{exactMoney(row.totalAmount)}</span>
          {Number(row.taxAmount) > 0 && (
            <span className="block text-caption text-muted">incl. {exactMoney(row.taxAmount)} VAT</span>
          )}
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>,
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          {row.status === "PENDING_APPROVAL" && (
            <Can do="accounts.expense.approve">
              <Button size="sm" variant="okOutline" icon="glyph-Check" onClick={() => setApproving(row)}>
                Approve
              </Button>
              <Button size="sm" variant="ghost" onClick={() => decide(row, "REJECTED")} disabled={pending}>
                Reject
              </Button>
            </Can>
          )}
          {row.status === "APPROVED" && (
            <Can do="accounts.expense.approve">
              <Button size="sm" variant="outline" icon="glyph-Banknote" onClick={() => setPaying(row)}>
                Mark paid
              </Button>
            </Can>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Awaiting approval" value={awaiting.length} tone={awaiting.length ? "warn" : "slate"} icon="glyph-Hourglass" />
        <MiniStat label="Approved, unpaid" value={money(unpaidTotal.toFixed(2), { compact: true })} tone="info" icon="glyph-FileText" />
        <MiniStat label="Paid" value={money(paidTotal.toFixed(2), { compact: true })} tone="ok" icon="glyph-CircleCheck" />
        <MiniStat label="Records" value={expenses.length} tone="slate" icon="glyph-List" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Expenses"
          rows={expenses}
          columns={columns}
          searchable
          searchKeys={["code", "description", "category", "vendorName"]}
          searchPlaceholder="Code, description, category or vendor…"
          exportable
          showPageSize
          pageSize={20}
          initialSort={{ key: "expenseDate", dir: "desc" }}
          empty={
            <EmptyState
              icon="glyph-Receipt"
              title="No expenses recorded"
              hint="Money the property spends is recorded here, approved, and only then marked paid."
            >
              <Can do="accounts.expense.create">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Record an expense
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="accounts.expense.create">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Record expense
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateExpenseModal
        open={creating}
        onClose={() => setCreating(false)}
        vendors={vendors}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <PayExpenseModal
        expense={paying}
        onClose={() => setPaying(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setPaying(null);
          router.refresh();
        }}
      />

      <ConfirmDialog pending={pending}
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        onConfirm={() => decide(approving, "APPROVED")}
        title="Approve this expense?"
        message={
          approving
            ? `${approving.description} for ${exactMoney(approving.totalAmount)} will be approved for payment. It still has to be marked paid separately.`
            : ""
        }
        confirmLabel="Yes, approve"
        tone="primary"
      />

      <Toast toast={toast} />
    </>
  );
}

function CreateExpenseModal({ open, onClose, vendors, onDone }) {
  const [form, setForm] = useState({
    vendorId: "",
    category: "Groceries",
    description: "",
    amount: "",
    taxAmount: "0.00",
    expenseDate: new Date().toISOString().slice(0, 10),
    notes: "",
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const total = (Number(form.amount) || 0) + (Number(form.taxAmount) || 0);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createExpenseAction({
        vendorId: form.vendorId || undefined,
        category: form.category,
        description: form.description,
        amount: form.amount,
        taxAmount: form.taxAmount || "0.00",
        expenseDate: form.expenseDate,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm({ ...form, description: "", amount: "", taxAmount: "0.00", notes: "" });
        onDone(`Expense ${result.data.code} recorded for approval.`);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record an expense"
      subtitle="Goes to approval before it can be paid"
      width="max-w-xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.description.trim().length < 2 || !(Number(form.amount) > 0)}>
            {pending ? "Recording…" : "Record expense"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <FormRow cols={2}>
        <Field label="Category" required>
          <Select value={form.category} onChange={(v) => set({ category: v })} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label="Vendor">
          <Select
            value={form.vendorId}
            onChange={(v) => set({ vendorId: v })}
            options={[{ value: "", label: "No vendor" }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]}
          />
        </Field>
      </FormRow>

      <Field label="Description" required>
        <Input value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="e.g. 50kg rice for the kitchen" />
      </Field>

      <FormRow cols={3}>
        <Field label="Amount" required hint="Before VAT">
          <Input value={form.amount} onChange={(e) => set({ amount: e.target.value })} placeholder="8000.00" inputMode="decimal" />
        </Field>
        <Field label="VAT" hint="As shown on the supplier bill">
          <Input value={form.taxAmount} onChange={(e) => set({ taxAmount: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="Date" required>
          <input
            type="date"
            value={form.expenseDate}
            onChange={(e) => set({ expenseDate: e.target.value })}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
      </FormRow>

      <div className="mt-1 flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2 text-xs">
        <span className="font-semibold text-muted">Total</span>
        <span className="tnum font-bold text-ink">{exactMoney(total.toFixed(2))}</span>
      </div>

      <Field label="Notes" className="mt-3">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}

function PayExpenseModal({ expense, onClose, onDone }) {
  const [mode, setMode] = useState("BANK");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await payExpenseAction({
        expenseId: expense.id,
        paidAt,
        paymentMode: mode,
        referenceNo: referenceNo || undefined,
      });
      if (result.ok) {
        setReferenceNo("");
        onDone(`Expense ${expense.code} marked paid.`);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Modal
      open={Boolean(expense)}
      onClose={onClose}
      title="Mark as paid"
      subtitle={expense ? `${expense.code} · ${exactMoney(expense.totalAmount)}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Saving…" : "Mark paid"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={2}>
        <Field label="Paid on" required>
          <input
            type="date"
            value={paidAt}
            onChange={(e) => setPaidAt(e.target.value)}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
        <Field label="Method" required>
          <Select value={mode} onChange={setMode} options={MODES} />
        </Field>
      </FormRow>
      <Field label="Reference">
        <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="Transaction or cheque number" />
      </Field>
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
