"use client";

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
  Modal,
  Progress,
  SectionTitle,
  Select,
  StatCard,
  SuccessPanel,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can, useCan } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate, money, pct } from "@/lib/format";
import {
  createInvoiceAction,
  creditInvoiceAction,
  invoiceDetailAction,
  issueInvoiceAction,
  runRecurringBillingAction,
  voidInvoiceAction,
} from "@/lib/server/actions/billing";
import RecordPaymentDialog from "@/components/admin/billing/RecordPaymentDialog";

/* ==========================================================================
   INVOICES

   The list is deliberately blunt about state: a draft is not a bill, a void is
   not a debt, and a credit note reads as negative money rather than being
   folded silently into the original.
   ========================================================================== */

const STATUS_TONE = {
  DRAFT: "slate",
  ISSUED: "info",
  PARTIALLY_PAID: "warn",
  PAID: "ok",
  OVERDUE: "bad",
  VOID: "slate",
  CANCELLED: "slate",
};

const CHARGE_TYPES = [
  { value: "RENT", label: "Rent" },
  { value: "DEPOSIT", label: "Security deposit" },
  { value: "ADMISSION_FEE", label: "Admission fee" },
  { value: "MEAL", label: "Meals" },
  { value: "LAUNDRY", label: "Laundry" },
  { value: "UTILITY", label: "Utilities" },
  { value: "PENALTY", label: "Penalty" },
  { value: "FINE", label: "Fine" },
  { value: "DAMAGE", label: "Damage" },
  { value: "CUSTOM", label: "Other charge" },
  { value: "DISCOUNT", label: "Discount" },
];

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

export default function InvoicesPanel({
  title,
  invoices,
  summary,
  ageing,
  residents,
  contractedMonthly,
  showRunBilling = false,
}) {
  const router = useRouter();
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [creditFor, setCreditFor] = useState(null);
  const [runOpen, setRunOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const canVoid = useCan("billing.invoice.void");

  async function openInvoice(invoiceId) {
    setLoadingDetail(true);
    setDetail({ loading: true });
    const result = await invoiceDetailAction(invoiceId);
    setLoadingDetail(false);
    if (result.ok) setDetail(result.data);
    else {
      setDetail(null);
      pushToast({ tone: "bad", message: result.error.message });
    }
  }

  function act(fn, successMessage) {
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        pushToast({ tone: "ok", message: successMessage });
        setConfirm(null);
        if (detail?.id) await openInvoice(detail.id);
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  const columns = [
    {
      key: "number",
      label: "Invoice",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.number}</span>
          {row.isCreditNote && <Badge tone="info" className="ml-2">Credit note</Badge>}
          <span className="block text-xs text-muted">
            {row.periodStart ? `${fmtDate(toIso(row.periodStart))} – ${fmtDate(toIso(row.periodEnd))}` : `${row.itemCount} line(s)`}
          </span>
        </div>
      ),
    },
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div>
          <span className="block truncate font-medium text-ink">{row.residentName}</span>
          <span className="block text-xs text-muted">
            {row.residentCode ?? "—"}
            {row.roomNumber && ` · room ${row.roomNumber}`}
          </span>
        </div>
      ),
    },
    {
      key: "dueDate",
      label: "Due",
      sortValue: (row) => new Date(row.dueDate).getTime(),
      render: (row) => (
        <div>
          <span className="block text-xs">{fmtDate(toIso(row.dueDate))}</span>
          {row.daysOverdue > 0 && Number(row.balance) > 0 && (
            <span className="block text-[0.6875rem] font-semibold text-bad">{row.daysOverdue}d overdue</span>
          )}
        </div>
      ),
    },
    {
      key: "grandTotal",
      label: "Total",
      sortValue: (row) => Number(row.grandTotal),
      render: (row) => <span className="tnum text-xs">{exactMoney(row.grandTotal)}</span>,
    },
    {
      key: "balance",
      label: "Balance",
      sortValue: (row) => Number(row.balance),
      render: (row) => (
        <span className={`tnum text-xs font-semibold ${Number(row.balance) > 0 ? "text-bad" : "text-muted"}`}>
          {exactMoney(row.balance)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>,
    },
  ];

  return (
    <>
      {summary && (
        <KpiRow cols={4}>
          <StatCard
            label="Invoiced this month"
            value={money(summary.invoiced, { compact: true })}
            sub={`${pct(summary.collectionRate, 1)} collected`}
            icon="fa-file-invoice"
            tone="brand"
          />
          <StatCard
            label="Collected"
            value={money(summary.collected, { compact: true })}
            sub={Number(summary.refunded) > 0 ? `${money(summary.refunded)} refunded` : "No refunds this month"}
            icon="fa-hand-holding-dollar"
            tone="ok"
          />
          <StatCard
            label="Outstanding"
            value={money(summary.outstanding, { compact: true })}
            sub={`${money(summary.overdue, { compact: true })} overdue`}
            icon="fa-triangle-exclamation"
            tone={Number(summary.outstanding) > 0 ? "warn" : "ok"}
          />
          <StatCard
            label="Contracted monthly"
            value={contractedMonthly ? money(contractedMonthly, { compact: true }) : money(summary.invoiced, { compact: true })}
            sub="Rent and meals across open stays"
            icon="fa-repeat"
            tone="violet"
          />
        </KpiRow>
      )}

      {ageing && ageing.some((b) => Number(b.amount) > 0) && (
        <Card className="mt-4">
          <SectionTitle title="Ageing" subtitle="Open balances by how late they are" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {ageing.map((bucket) => (
              <div key={bucket.key} className="rounded-lg border border-line bg-surface-2 p-3">
                <p className="text-[0.625rem] font-bold uppercase tracking-wider text-muted">{bucket.label}</p>
                <p className={`tnum mt-1 text-sm font-bold ${bucket.key === "current" ? "text-ink" : "text-bad"}`}>
                  {money(bucket.amount)}
                </p>
                <p className="text-[0.6875rem] text-muted">
                  {bucket.count} invoice{bucket.count === 1 ? "" : "s"}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title={title}
          rows={invoices}
          columns={columns}
          searchable
          searchKeys={["number", "residentName", "residentCode", "roomNumber"]}
          searchPlaceholder="Invoice number, resident or room…"
          exportable
          showPageSize
          pageSize={20}
          initialSort={{ key: "dueDate", dir: "asc" }}
          onRowClick={(row) => openInvoice(row.id)}
          empty={
            <EmptyState
              icon="fa-file-invoice-dollar"
              title="Nothing here"
              hint="Invoices appear as they are raised, either one at a time or by running the monthly billing."
            />
          }
          actions={
            <Toolbar>
              {showRunBilling && (
                <Can do="billing.invoice.issue">
                  <Button size="sm" variant="outline" icon="fa-repeat" onClick={() => setRunOpen(true)}>
                    Run monthly billing
                  </Button>
                </Can>
              )}
              <Can do="billing.invoice.create">
                <Button size="sm" icon="fa-plus" onClick={() => setCreating(true)}>
                  New invoice
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      {/* ---- invoice detail ---- */}
      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail && !detail.loading ? detail.number : "Invoice"}
        subtitle={detail && !detail.loading ? `${detail.residentName} · ${detail.status.toLowerCase().replace(/_/g, " ")}` : undefined}
        width="max-w-2xl"
        footer={
          detail && !detail.loading ? (
            <>
              {detail.status === "DRAFT" && (
                <Can do="billing.invoice.issue">
                  <Button
                    disabled={pending}
                    onClick={() => act(() => issueInvoiceAction({ invoiceId: detail.id }), "Invoice issued.")}
                  >
                    Issue invoice
                  </Button>
                </Can>
              )}
              {["ISSUED", "PARTIALLY_PAID", "OVERDUE"].includes(detail.status) && (
                <>
                  <Can do="billing.payment.record">
                    <Button
                      variant="outline"
                      onClick={() => setPaying({ residentId: detail.residentId, residentName: detail.residentName })}
                    >
                      Record payment
                    </Button>
                  </Can>
                  {canVoid && (
                    <Button variant="dangerOutline" onClick={() => setCreditFor(detail)}>
                      Credit note
                    </Button>
                  )}
                </>
              )}
              {detail.status === "ISSUED" && Number(detail.amountPaid) === 0 && canVoid && (
                <Button
                  variant="dangerOutline"
                  onClick={() =>
                    setConfirm({
                      title: "Void this invoice?",
                      message: `Invoice ${detail.number} for ${exactMoney(detail.grandTotal)} will stop counting as debt. It is not deleted — it stays on the record marked void, with your reason.`,
                      needsReason: true,
                      run: (reason) => voidInvoiceAction({ invoiceId: detail.id, reason }),
                      success: "Invoice voided.",
                    })
                  }
                >
                  Void
                </Button>
              )}
            </>
          ) : null
        }
      >
        {detail?.loading && (
          <p className="py-8 text-center text-sm text-muted">
            <i className="fas fa-circle-notch fa-spin mr-2" />
            Loading invoice…
          </p>
        )}

        {detail && !detail.loading && <InvoiceDetail detail={detail} />}
      </Drawer>

      {/* ---- create ---- */}
      <CreateInvoiceModal
        open={creating}
        onClose={() => setCreating(false)}
        residents={residents}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      {/* ---- credit note ---- */}
      <CreditNoteModal
        invoice={creditFor}
        onClose={() => setCreditFor(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreditFor(null);
          if (detail?.id) openInvoice(detail.id);
          router.refresh();
        }}
      />

      {/* ---- recurring billing ---- */}
      <RunBillingModal
        open={runOpen}
        onClose={() => setRunOpen(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          router.refresh();
        }}
      />

      <RecordPaymentDialog
        open={Boolean(paying)}
        onClose={() => setPaying(null)}
        residents={residents}
        preselect={paying}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setPaying(null);
          if (detail?.id) openInvoice(detail.id);
          router.refresh();
        }}
      />

      <ReasonConfirm confirm={confirm} onClose={() => setConfirm(null)} onRun={act} pending={pending} />

      <Toast toast={toast} />
    </>
  );
}

/* -------------------------------------------------------------------------- */

function InvoiceDetail({ detail }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={STATUS_TONE[detail.status]}>{detail.status.toLowerCase().replace(/_/g, " ")}</Badge>
        {detail.isCreditNote && <Badge tone="info">Credit note</Badge>}
        {detail.daysOverdue > 0 && Number(detail.balance) > 0 && <Badge tone="bad">{detail.daysOverdue} days overdue</Badge>}
      </div>

      <DetailList
        cols={2}
        items={[
          { label: "Resident", value: `${detail.residentName}${detail.residentCode ? ` (${detail.residentCode})` : ""}` },
          { label: "Room / bed", value: detail.roomNumber ? `${detail.roomNumber} · ${detail.bedLabel ?? "—"}` : "—" },
          { label: "Issued", value: fmtDate(toIso(detail.issueDate)) },
          { label: "Due", value: fmtDate(toIso(detail.dueDate)) },
          ...(detail.issuedByName ? [{ label: "Issued by", value: detail.issuedByName }] : []),
          ...(detail.periodStart
            ? [{ label: "Period", value: `${fmtDate(toIso(detail.periodStart))} – ${fmtDate(toIso(detail.periodEnd))}` }]
            : []),
        ]}
      />

      {detail.cancelReason && (
        <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <i className="fas fa-ban mt-0.5 text-bad" />
          <span>
            <strong className="text-ink">Voided</strong> by {detail.cancelledByName ?? "—"}: {detail.cancelReason}
          </span>
        </p>
      )}

      {/* lines */}
      <div className="rounded-xl border border-line">
        <p className="border-b border-line px-4 py-2.5 text-xs font-semibold text-ink-2">Charges</p>
        <ul className="divide-y divide-line">
          {detail.items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-[0.8125rem]">
              <span className="min-w-0">
                <span className="block truncate text-ink">{item.description}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <Badge tone="slate">{item.chargeType.toLowerCase().replace(/_/g, " ")}</Badge>
                  {Number(item.quantity) !== 1 && (
                    <span className="text-[0.6875rem] text-muted">
                      {item.quantity} × {exactMoney(item.unitPrice)}
                    </span>
                  )}
                  {Number(item.discountAmount) > 0 && (
                    <span className="text-[0.6875rem] text-ok">less {exactMoney(item.discountAmount)}</span>
                  )}
                </span>
              </span>
              <span className="tnum flex-none font-semibold text-ink">{exactMoney(item.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-line bg-surface-2 px-4 py-3 text-[0.8125rem]">
          <Row label="Subtotal" value={exactMoney(detail.subtotal)} />
          {Number(detail.discountTotal) > 0 && <Row label="Discounts" value={`− ${exactMoney(detail.discountTotal)}`} tone="ok" />}
          {Number(detail.taxTotal) > 0 && <Row label={`VAT @ ${detail.taxRate}%`} value={exactMoney(detail.taxTotal)} />}
          <Row label="Total" value={exactMoney(detail.grandTotal)} bold />
          <Row label="Paid" value={exactMoney(detail.amountPaid)} tone="ok" />
          <Row label="Balance" value={exactMoney(detail.balance)} bold tone={Number(detail.balance) > 0 ? "bad" : "ok"} />
        </div>
      </div>

      {detail.plan && (
        <div>
          <SectionTitle
            title="Payment schedule"
            subtitle={detail.plan.type === "ONE_SHOT" ? "Payable in full" : `${detail.plan.installments.length} instalments`}
          />
          <ul className="divide-y divide-line rounded-xl border border-line">
            {detail.plan.installments.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem]">
                <span>
                  <span className="text-ink">
                    Instalment {i.sequence} · due {fmtDate(toIso(i.dueDate))}
                  </span>
                  {i.waiveReason && <span className="block text-[0.6875rem] italic text-muted">{i.waiveReason}</span>}
                </span>
                <span className="flex flex-none items-center gap-2">
                  <span className="tnum font-semibold text-ink">{exactMoney(i.amount)}</span>
                  <Badge tone={i.status === "PAID" ? "ok" : i.status === "WAIVED" ? "slate" : i.status === "PARTIALLY_PAID" ? "warn" : "info"}>
                    {i.status.toLowerCase().replace(/_/g, " ")}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {detail.payments.length > 0 && (
        <div>
          <SectionTitle title="Payments applied" />
          <ul className="divide-y divide-line rounded-xl border border-line">
            {detail.payments.map((p) => (
              <li key={p.allocationId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem]">
                <span>
                  <span className="block text-ink">{p.receiptNumber}</span>
                  <span className="block text-xs text-muted">
                    {fmtDate(toIso(p.paidAt))} · {p.mode.toLowerCase()}
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  <span className="tnum font-semibold text-ok">{exactMoney(p.amount)}</span>
                  {p.status === "REVERSED" && <Badge tone="bad">reversed</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {detail.creditNotes.length > 0 && (
        <div>
          <SectionTitle title="Credit notes against this invoice" />
          <ul className="divide-y divide-line rounded-xl border border-line">
            {detail.creditNotes.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[0.8125rem]">
                <span className="text-ink">{c.number}</span>
                <span className="tnum font-semibold text-info">{exactMoney(c.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {detail.notes && <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">{detail.notes}</p>}
    </div>
  );
}

function Row({ label, value, bold, tone }) {
  const toneClass = tone === "ok" ? "text-ok" : tone === "bad" ? "text-bad" : "text-ink";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={bold ? "font-bold text-ink" : "text-muted"}>{label}</span>
      <span className={`tnum ${bold ? "font-bold" : "font-semibold"} ${toneClass}`}>{value}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function CreateInvoiceModal({ open, onClose, residents, onDone }) {
  const emptyLine = () => ({ chargeType: "CUSTOM", description: "", quantity: "1", unitPrice: "", discountAmount: "0.00", taxable: false });
  const [residentId, setResidentId] = useState("");
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(() => addDays(7));
  const [taxRate, setTaxRate] = useState("0.00");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([emptyLine()]);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const canDiscount = useCan("billing.discount.apply");
  const canIssue = useCan("billing.invoice.issue");

  const total = lines.reduce((sum, l) => {
    const gross = Math.round((Number(l.unitPrice) || 0) * 100) * (Number(l.quantity) || 0);
    return sum + gross - Math.round((Number(l.discountAmount) || 0) * 100);
  }, 0);

  function submit(issueNow) {
    setError(null);
    const resident = residents.find((r) => r.id === residentId);
    startTransition(async () => {
      const result = await createInvoiceAction({
        residentId: residentId || undefined,
        stayId: resident?.stayId || undefined,
        issueDate,
        dueDate,
        taxRate,
        notes: notes || undefined,
        items: lines.map((l) => ({
          chargeType: l.chargeType,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountAmount: l.discountAmount || "0.00",
          taxable: l.taxable,
        })),
        issueNow,
      });
      if (result.ok) {
        setResidentId("");
        setLines([emptyLine()]);
        setNotes("");
        onDone(issueNow ? `Invoice ${result.data.number} issued.` : "Draft invoice saved.");
      } else {
        setError(result.error);
      }
    });
  }

  const valid = lines.every((l) => l.description.trim().length >= 2 && Number(l.unitPrice) !== 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New invoice"
      subtitle="Save it as a draft to keep editing, or issue it to make it final"
      width="max-w-3xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="soft" onClick={() => submit(false)} disabled={!valid || pending}>
            Save draft
          </Button>
          {canIssue && (
            <Button onClick={() => submit(true)} disabled={!valid || pending}>
              {pending ? "Working…" : "Issue now"}
            </Button>
          )}
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs leading-relaxed text-bad">
          <p className="font-semibold">{error.message}</p>
          {error.fields && (
            <ul className="mt-1.5 ml-4 list-disc">
              {Object.entries(error.fields).map(([f, m]) => (
                <li key={f}>
                  {f.split(".").pop()}: {m.join(" ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <FormRow cols={2}>
        <Field label="Resident" hint="Leave blank for a general invoice">
          <Select
            value={residentId}
            onChange={setResidentId}
            options={[
              { value: "", label: "No resident" },
              ...residents.map((r) => ({ value: r.id, label: `${r.fullName} (${r.code})` })),
            ]}
          />
        </Field>
        <Field label="VAT rate" hint="13% is Nepal's standard rate; 0 for exempt accommodation">
          <Select
            value={taxRate}
            onChange={setTaxRate}
            options={[
              { value: "0.00", label: "No VAT" },
              { value: "13.00", label: "13% VAT" },
            ]}
          />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Issue date" required>
          <DateBox value={issueDate} onChange={setIssueDate} />
        </Field>
        <Field label="Due date" required>
          <DateBox value={dueDate} onChange={setDueDate} />
        </Field>
      </FormRow>

      <p className="mb-2 mt-4 text-xs font-semibold text-ink-2">Charges</p>
      <div className="space-y-2">
        {lines.map((line, index) => (
          <div key={index} className="rounded-lg border border-line p-3">
            <FormRow cols={2}>
              <Field label="Type">
                <Select
                  value={line.chargeType}
                  onChange={(v) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, chargeType: v } : l)))}
                  options={CHARGE_TYPES.filter((t) => t.value !== "DISCOUNT" || canDiscount)}
                />
              </Field>
              <Field label="Description" required>
                <Input
                  value={line.description}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, description: e.target.value } : l)))}
                  placeholder="e.g. September rent"
                />
              </Field>
            </FormRow>
            <FormRow cols={3}>
              <Field label="Quantity">
                <Input
                  value={line.quantity}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l)))}
                />
              </Field>
              <Field label="Unit price" required hint={line.chargeType === "DISCOUNT" ? "Use a negative amount" : undefined}>
                <Input
                  value={line.unitPrice}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, unitPrice: e.target.value } : l)))}
                  placeholder="12000.00"
                />
              </Field>
              <Field label="Line discount">
                <Input
                  value={line.discountAmount}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, discountAmount: e.target.value } : l)))}
                  disabled={!canDiscount}
                />
              </Field>
            </FormRow>
            <div className="mt-2 flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={line.taxable}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, taxable: e.target.checked } : l)))}
                />
                Subject to VAT
              </label>
              {lines.length > 1 && (
                <button
                  type="button"
                  className="text-xs text-muted transition hover:text-bad"
                  onClick={() => setLines((ls) => ls.filter((_, i) => i !== index))}
                >
                  Remove line
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Button size="sm" variant="outline" icon="fa-plus" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          Add line
        </Button>
        <span className="tnum text-sm font-bold text-ink">Total {exactMoney((total / 100).toFixed(2))}</span>
      </div>

      <Field label="Notes" className="mt-4">
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  );
}

function CreditNoteModal({ invoice, onClose, onDone }) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await creditInvoiceAction({
        invoiceId: invoice.id,
        reason,
        amount: amount || undefined,
      });
      if (result.ok) {
        setAmount("");
        setReason("");
        onDone(`Credit note ${result.data.number} raised.`);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title="Raise a credit note"
      subtitle={invoice ? `Against ${invoice.number}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={reason.trim().length < 5 || pending}>
            {pending ? "Raising…" : "Raise credit note"}
          </Button>
        </>
      }
    >
      {error && <p className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <i className="fas fa-circle-info mt-0.5 text-brand" />
        The original invoice stays exactly as it is. The credit note is its own numbered document, so both sides of the
        correction remain visible.
      </p>
      <Field label="Amount" hint={invoice ? `Leave blank to credit the full outstanding ${exactMoney(invoice.balance)}` : undefined}>
        <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={invoice?.balance} />
      </Field>
      <Field label="Reason" required>
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Billed for meals the resident had opted out of." />
      </Field>
    </Modal>
  );
}

function RunBillingModal({ open, onClose, onDone }) {
  const [periodStart, setPeriodStart] = useState(() => new Date().toISOString().slice(0, 8) + "01");
  const [dueDate, setDueDate] = useState(() => addDays(7));
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function run(dryRun) {
    setError(null);
    startTransition(async () => {
      const result = await runRecurringBillingAction({ periodStart, dueDate, dryRun });
      if (result.ok) {
        if (dryRun) setPreview(result.data);
        else {
          setPreview(null);
          onDone(`Billed ${result.data.created} resident(s) for ${money(result.data.total)}.`);
          onClose();
        }
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Run monthly billing"
      subtitle="Raises rent and meal invoices for every open stay"
      width="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="soft" onClick={() => run(true)} disabled={pending}>
            Preview
          </Button>
          <Button onClick={() => run(false)} disabled={pending || !preview || preview.wouldBill === 0}>
            {pending ? "Billing…" : preview ? `Bill ${preview.wouldBill} resident(s)` : "Preview first"}
          </Button>
        </>
      }
    >
      {error && <p className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <FormRow cols={2}>
        <Field label="Billing month" required hint="Any date inside the month">
          <DateBox value={periodStart} onChange={setPeriodStart} />
        </Field>
        <Field label="Due date" required>
          <DateBox value={dueDate} onChange={setDueDate} />
        </Field>
      </FormRow>

      <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <i className="fas fa-shield-halved mt-0.5 text-brand" />
        Running this twice for the same month is safe: any stay already invoiced for the period is skipped rather than
        billed again.
      </p>

      {preview && (
        <div className="mt-4">
          <SectionTitle
            title={`${preview.wouldBill} to bill · ${preview.wouldSkip} already invoiced`}
            subtitle={`Total ${exactMoney(preview.total)}`}
          />
          <ul className="thin-scroll max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {preview.rows.map((row) => (
              <li key={row.stayId} className="flex items-center justify-between gap-3 px-3.5 py-2 text-[0.8125rem]">
                <span className="min-w-0">
                  <span className="block truncate text-ink">{row.residentName}</span>
                  <span className="block text-xs text-muted">
                    {row.roomNumber ? `Room ${row.roomNumber} · ${row.bedLabel}` : "No bed"}
                    {row.mealPlanName && ` · ${row.mealPlanName}`}
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  <span className="tnum font-semibold text-ink">{exactMoney(row.total)}</span>
                  {row.alreadyBilled && <Badge tone="slate">already billed</Badge>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function ReasonConfirm({ confirm, onClose, onRun, pending }) {
  const [reason, setReason] = useState("");

  if (!confirm) return null;

  if (!confirm.needsReason) {
    return (
      <ConfirmDialog
        open
        onClose={onClose}
        onConfirm={() => onRun(() => confirm.run(), confirm.success)}
        title={confirm.title}
        message={confirm.message}
      />
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={confirm.title}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 5 || pending}
            onClick={() => {
              onRun(() => confirm.run(reason), confirm.success);
              setReason("");
            }}
          >
            {pending ? "Working…" : "Confirm"}
          </Button>
        </>
      }
    >
      <p className="mb-3 flex items-start gap-2.5 text-[0.8125rem] leading-relaxed text-ink-2">
        <i className="fas fa-triangle-exclamation mt-0.5 flex-none text-warn" />
        <span>{confirm.message}</span>
      </p>
      <Field label="Reason" required>
        <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function DateBox({ value, onChange }) {
  return (
    <input
      type="date"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink outline-none transition focus:border-brand"
    />
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
