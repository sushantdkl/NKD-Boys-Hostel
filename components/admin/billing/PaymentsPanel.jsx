"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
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
import { exactMoney, fmtDate, money } from "@/lib/format";
import { decideRefundAction, reversePaymentAction } from "@/lib/server/actions/billing";
import RecordPaymentDialog from "@/components/admin/billing/RecordPaymentDialog";

/* Receipts and refunds. Nothing on this screen edits money after the fact:
   the only correction available is a reversal, which is itself recorded. */

const STATUS_TONE = { COMPLETED: "ok", PENDING: "warn", FAILED: "bad", REVERSED: "slate" };
const REFUND_TONE = { REQUESTED: "warn", APPROVED: "info", PROCESSED: "ok", REJECTED: "bad", CANCELLED: "slate" };

export default function PaymentsPanel({ payments, refunds, residents, summary }) {
  const router = useRouter();
  const [recording, setRecording] = useState(false);
  const [reversing, setReversing] = useState(null);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const inbound = payments.filter((p) => p.direction === "INBOUND" && p.status === "COMPLETED");
  const reversed = payments.filter((p) => p.status === "REVERSED");
  const outbound = payments.filter((p) => p.direction === "OUTBOUND");
  const pendingRefunds = refunds.filter((r) => r.status === "REQUESTED");

  function reverse() {
    const payment = reversing;
    startTransition(async () => {
      const result = await reversePaymentAction({ paymentId: payment.id, reason });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Receipt ${payment.receiptNumber} reversed.` });
        setReversing(null);
        setReason("");
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  function decide(refund, decision) {
    startTransition(async () => {
      const result = await decideRefundAction({ refundId: refund.id, decision });
      if (result.ok) {
        pushToast({
          tone: decision === "APPROVED" ? "ok" : "bad",
          message: decision === "APPROVED" ? "Refund paid." : "Refund rejected.",
        });
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  const paymentColumns = [
    {
      key: "receiptNumber",
      label: "Receipt",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.receiptNumber}</span>
          <span className="block text-xs text-muted">
            {fmtDate(toIso(row.paidAt))}
            {row.referenceNo && ` · ${row.referenceNo}`}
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
          <span className="block text-xs text-muted">{row.residentCode ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "amount",
      label: "Amount",
      sortValue: (row) => Number(row.amount),
      render: (row) => (
        <span className={`tnum text-xs font-semibold ${row.direction === "OUTBOUND" ? "text-bad" : "text-ok"}`}>
          {row.direction === "OUTBOUND" ? "− " : ""}
          {exactMoney(row.amount)}
        </span>
      ),
    },
    {
      key: "appliedTo",
      label: "Applied to",
      render: (row) =>
        row.appliedTo.length ? (
          <span className="text-xs text-muted">{row.appliedTo.join(", ")}</span>
        ) : Number(row.unallocatedAmount) > 0 ? (
          <Badge tone="info">{exactMoney(row.unallocatedAmount)} credit</Badge>
        ) : (
          <span className="text-xs text-faint">—</span>
        ),
    },
    { key: "mode", label: "Method", render: (row) => <span className="text-xs">{row.mode.toLowerCase()}</span> },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase()}</Badge>
          {row.reversalReason && (
            <span className="mt-1 block max-w-[180px] truncate text-[0.6875rem] text-muted" title={row.reversalReason}>
              {row.reversalReason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) =>
        row.status === "COMPLETED" && row.direction === "INBOUND" ? (
          <div className="flex justify-end">
            <Can do="billing.payment.reverse">
              <Button size="sm" variant="ghost" icon="fa-rotate-left" onClick={() => setReversing(row)}>
                Reverse
              </Button>
            </Can>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Receipts this month" value={inbound.length} tone="ok" icon="fa-receipt" />
        <MiniStat
          label="Collected"
          value={money(summary.collected, { compact: true })}
          tone="ok"
          icon="fa-hand-holding-dollar"
        />
        <MiniStat label="Reversed" value={reversed.length} tone={reversed.length ? "warn" : "slate"} icon="fa-rotate-left" />
        <MiniStat
          label="Refunds pending"
          value={pendingRefunds.length}
          tone={pendingRefunds.length ? "warn" : "slate"}
          icon="fa-money-bill-transfer"
        />
      </KpiRow>

      {pendingRefunds.length > 0 && (
        <Card className="mt-4">
          <SectionTitle title="Refunds awaiting a decision" subtitle="Approving one pays the money out and issues an outbound receipt" />
          <ul className="divide-y divide-line rounded-xl border border-line">
            {pendingRefunds.map((refund) => (
              <li key={refund.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-[0.8125rem] font-semibold text-ink">
                    {refund.refundNumber} · {refund.residentName}
                  </span>
                  <span className="block text-xs text-muted">{refund.reason}</span>
                  <span className="block text-[0.6875rem] text-faint">
                    Requested {fmtDate(toIso(refund.requestedAt))} by {refund.requestedByName ?? "—"}
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  <span className="tnum text-sm font-bold text-bad">{exactMoney(refund.amount)}</span>
                  <Can do="billing.refund.approve">
                    <Button size="sm" variant="okOutline" disabled={pending} onClick={() => decide(refund, "APPROVED")}>
                      Pay
                    </Button>
                    <Button size="sm" variant="dangerOutline" disabled={pending} onClick={() => decide(refund, "REJECTED")}>
                      Reject
                    </Button>
                  </Can>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="Receipts"
          rows={payments}
          columns={paymentColumns}
          searchable
          searchKeys={["receiptNumber", "residentName", "residentCode", "referenceNo"]}
          searchPlaceholder="Receipt number, resident or reference…"
          exportable
          showPageSize
          pageSize={20}
          initialSort={{ key: "paidAt", dir: "desc" }}
          empty={
            <EmptyState
              icon="fa-receipt"
              title="No payments recorded yet"
              hint="Every receipt issued appears here, including reversed ones — nothing is removed from this list."
            >
              <Can do="billing.payment.record">
                <Button icon="fa-plus" onClick={() => setRecording(true)}>
                  Record a payment
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="billing.payment.record">
                <Button size="sm" icon="fa-plus" onClick={() => setRecording(true)}>
                  Record payment
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      {outbound.length > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <i className="fas fa-circle-info mt-0.5 text-brand" />
          {outbound.length} outbound receipt{outbound.length === 1 ? "" : "s"} in this list record money refunded to
          residents, shown as negative amounts.
        </p>
      )}

      <RecordPaymentDialog
        open={recording}
        onClose={() => setRecording(false)}
        residents={residents}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setRecording(false);
          router.refresh();
        }}
      />

      <Modal
        open={Boolean(reversing)}
        onClose={() => {
          setReversing(null);
          setReason("");
        }}
        title="Reverse this receipt"
        subtitle={reversing ? `${reversing.receiptNumber} · ${exactMoney(reversing.amount)}` : undefined}
        width="max-w-md"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setReversing(null);
                setReason("");
              }}
            >
              Cancel
            </Button>
            <Button variant="danger" disabled={reason.trim().length < 5 || pending} onClick={reverse}>
              {pending ? "Reversing…" : "Reverse receipt"}
            </Button>
          </>
        }
      >
        <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <i className="fas fa-circle-info mt-0.5 text-brand" />
          The receipt is not deleted. It stays on the record marked reversed, with your reason, and every invoice it was
          applied to returns to what it owed before.
        </p>
        <Field label="Reason" required>
          <Textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Cheque bounced. / Entered against the wrong resident."
          />
        </Field>
      </Modal>

      <Toast toast={toast} />
    </>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
