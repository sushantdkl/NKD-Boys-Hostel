"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useEffect, useRef, useState, useTransition } from "react";
import {
  Badge,
  Button,
  DetailList,
  Field,
  FileDrop,
  FormRow,
  Input,
  Modal,
  RadioGroup,
  SectionTitle,
  Select,
  SuccessPanel,
  Textarea,
} from "@/components/admin/ui";
import { exactMoney, fmtDate } from "@/lib/format";
import { recordPaymentAction, residentAccountAction } from "@/server/actions/billing";
import { uploadDocumentAction } from "@/server/actions/residents";

/* ==========================================================================
   RECORD A PAYMENT

   Two modes:
     AUTOMATIC   apply the money oldest-invoice-first, which is what a front
                 desk wants nine times out of ten
     MANUAL      choose exactly how much lands on each invoice

   Either way the running tally is shown against what was actually received, so
   an over-allocation is obvious before it is submitted rather than bouncing
   back as a server error.
   ========================================================================== */

const MODES = [
  { value: "CASH", label: "Cash" },
  { value: "QR", label: "QR / wallet" },
  { value: "BANK", label: "Bank transfer" },
  { value: "CARD", label: "Card" },
  { value: "ONLINE", label: "Online" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

const paisa = (v) => Math.round((Number(v) || 0) * 100);

export default function RecordPaymentDialog({ open, onClose, residents, preselect, onDone }) {
  const requestKey = useRef(null);
  const [review, setReview] = useState(false);
  const [residentId, setResidentId] = useState("");
  const [account, setAccount] = useState(null);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState("CASH");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceNo, setReferenceNo] = useState("");
  const [notes, setNotes] = useState("");
  const [manual, setManual] = useState(false);
  const [split, setSplit] = useState({});
  const [proofFileId, setProofFileId] = useState("");
  const [proofName, setProofName] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [pending, startTransition] = useTransition();

  /* The resident being paid for. When the caller preselects one (opening from
     an invoice), that wins; otherwise it is whoever was picked in the form. */
  const activeResidentId = preselect?.residentId ?? residentId;

  /* Fetch their open invoices whenever that changes.
     `loading` is DERIVED from whether the loaded account matches the resident
     we want, rather than being flipped on synchronously inside the effect -
     a synchronous setState in an effect body triggers a second render pass
     before the browser paints, which React rightly warns about. */
  const loading = Boolean(activeResidentId) && account?.forId !== activeResidentId;

  useEffect(() => {
    if (!open || !activeResidentId) return undefined;
    if (account?.forId === activeResidentId) return undefined;

    let cancelled = false;
    residentAccountAction(activeResidentId).then((res) => {
      if (cancelled) return;
      if (res.ok) setAccount({ forId: activeResidentId, ...res.data });
      else setError(res.error);
    });

    return () => {
      cancelled = true;
    };
  }, [open, activeResidentId, account?.forId]);

  function reset() {
    requestKey.current = null;
    setReview(false);
    setResidentId("");
    setAccount(null);
    setAmount("");
    setMode("CASH");
    setReferenceNo("");
    setNotes("");
    setManual(false);
    setSplit({});
    setProofFileId("");
    setProofName(null);
    setError(null);
    setResult(null);
  }

  async function uploadProof(file) {
    setUploading(true);
    const body = new FormData();
    body.set("file", file);
    body.set("kind", "PAYMENT_RECEIPT");
    const res = await uploadDocumentAction(body);
    setUploading(false);
    if (res.ok) {
      setProofFileId(res.data.id);
      setProofName(res.data.name);
    } else {
      setError(res.error);
    }
  }

  const allocations = manual
    ? Object.entries(split)
        .filter(([, value]) => paisa(value) > 0)
        .map(([invoiceId, value]) => ({ invoiceId, amount: value }))
    : [];

  const allocatedPaisa = allocations.reduce((total, a) => total + paisa(a.amount), 0);
  const receivedPaisa = paisa(amount);
  const unallocatedPaisa = receivedPaisa - allocatedPaisa;
  const overAllocated = manual && unallocatedPaisa < 0;

  function submit() {
    setError(null);
    if (!review) { setReview(true); return; }
    requestKey.current ??= crypto.randomUUID();
    startTransition(async () => {
      const res = await recordPaymentAction({
        idempotencyKey: requestKey.current,
        residentId: activeResidentId,
        amount,
        mode,
        paidAt,
        referenceNo: referenceNo || undefined,
        notes: notes || undefined,
        proofFileId: proofFileId || undefined,
        allocations,
      }).catch(() => ({ ok: false, error: { message: "Payment status unknown. Retry unchanged to recover the same receipt." } }));
      if (res.ok) setResult(res.data);
      else setError(res.error);
    });
  }

  const canSubmit = Boolean(activeResidentId && !loading && !uploading && receivedPaisa > 0 && !overAllocated &&
    (mode === "CASH" || referenceNo.trim()) && (!manual || allocations.length > 0));

  return (
    <Modal
      open={open}
      onClose={() => {
        if (pending) return;
        reset();
        onClose();
      }}
      title={result ? "Payment recorded" : "Record a payment"}
      subtitle={result ? undefined : preselect?.residentName ?? "Money received from a resident"}
      width="max-w-2xl"
      footer={
        result ? (
          <Button
            onClick={() => {
              const message = `Receipt ${result.payment.receiptNumber} for ${exactMoney(result.payment.amount)}.`;
              reset();
              onDone(message);
            }}
          >
            Done
          </Button>
        ) : (
          <>
            <Button
              variant="outline"
              onClick={() => {
                if (review) { setReview(false); return; }
                reset();
                onClose();
              }}
              disabled={pending}
            >
              {review ? "Edit" : "Cancel"}
            </Button>
            <Button onClick={submit} disabled={!canSubmit || pending}>
              {pending ? "Recording…" : review ? "Confirm receipt" : "Review payment"}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <SuccessPanel
          title={`${exactMoney(result.payment.amount)} received`}
          message={`Receipt ${result.payment.receiptNumber} issued to ${result.resident.fullName}.`}
        >
          <div className="mx-auto max-w-sm text-left">
            <DetailList
              cols={1}
              items={[
                { label: "Applied to invoices", value: exactMoney(result.payment.allocated) },
                {
                  label: "Held as credit",
                  value:
                    Number(result.payment.unallocated) > 0
                      ? `${exactMoney(result.payment.unallocated)} — sits on their account`
                      : "None",
                },
                { label: "Method", value: result.payment.mode.toLowerCase() },
              ]}
            />
          </div>
        </SuccessPanel>
      ) : (
        <>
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

          {review ? (
            <DetailList cols={1} items={[
              { label: "Resident", value: account?.resident.fullName },
              { label: "Receipt", value: exactMoney(amount) },
              { label: "Date", value: paidAt },
              { label: "Tender", value: [mode, referenceNo].filter(Boolean).join(" · ") },
              { label: "Allocation", value: manual ? exactMoney((allocatedPaisa / 100).toFixed(2)) : "Oldest due first" },
              { label: "Current dues", value: exactMoney(account?.outstanding) },
            ]} />
          ) : <>
          {!preselect?.residentId && (
            <Field label="Resident" required>
              <Select
                value={residentId}
                onChange={(id) => { setResidentId(id); setSplit({}); setAccount(null); }}
                options={[
                  { value: "", label: "Choose a resident…" },
                  ...residents.map((r) => ({ value: r.id, label: `${r.fullName} (${r.code})` })),
                ]}
              />
            </Field>
          )}

          {loading && (
            <p className="py-4 text-center text-sm text-muted">
              <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
              Loading their account…
            </p>
          )}

          {account && (
            <div className="mb-4 rounded-xl border border-line bg-surface-2 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body font-bold text-ink">{account.resident.fullName}</span>
                <span className="flex items-center gap-2">
                  {Number(account.outstanding) > 0 ? (
                    <Badge tone="bad">{exactMoney(account.outstanding)} owing</Badge>
                  ) : (
                    <Badge tone="ok">Settled</Badge>
                  )}
                  {Number(account.credit) > 0 && <Badge tone="info">{exactMoney(account.credit)} credit</Badge>}
                </span>
              </div>
              {account.openInvoices.length === 0 && (
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  They have no open invoices. Anything received now will be held as credit against future bills.
                </p>
              )}
            </div>
          )}

          <FormRow cols={3}>
            <Field label="Amount received" required>
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="12000.00" inputMode="decimal" />
            </Field>
            <Field label="Received on" required>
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

          <FormRow cols={2}>
            <Field label="Reference" required={mode !== "CASH"} hint="Transaction id, cheque number or wallet reference">
              <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
            </Field>
            <Field label="Proof" hint="Deposit slip or QR screenshot">
              <FileDrop
                label="Attach proof"
                fileName={proofName}
                busy={uploading}
                onSelect={uploadProof}
                onClear={() => {
                  setProofFileId("");
                  setProofName(null);
                }}
              />
            </Field>
          </FormRow>

          {account && account.openInvoices.length > 0 && (
            <div className="mt-4">
              <SectionTitle title="How should it be applied?" />
              <RadioGroup
                value={manual ? "MANUAL" : "AUTO"}
                onChange={(v) => setManual(v === "MANUAL")}
                options={[
                  { value: "AUTO", label: "Oldest invoice first", hint: "The usual choice." },
                  { value: "MANUAL", label: "Choose per invoice", hint: "Split it yourself." },
                ]}
              />

              <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
                {account.openInvoices.map((inv) => (
                  <li key={inv.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-body">
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{inv.number}</span>
                      <span className="block text-xs text-muted">
                        due {fmtDate(toIso(inv.dueDate))} · {exactMoney(inv.balance)} outstanding
                      </span>
                    </span>
                    {manual ? (
                      <Input
                        className="w-32 flex-none"
                        value={split[inv.id] ?? ""}
                        placeholder="0.00"
                        inputMode="decimal"
                        onChange={(e) => setSplit((s) => ({ ...s, [inv.id]: e.target.value }))}
                      />
                    ) : (
                      <span className="tnum flex-none text-xs font-semibold text-bad">{exactMoney(inv.balance)}</span>
                    )}
                  </li>
                ))}
              </ul>

              {manual && (
                <div
                  className={`mt-2 flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold ${
                    overAllocated ? "bg-bad-soft text-bad" : "bg-surface-2 text-muted"
                  }`}
                >
                  <span>
                    {overAllocated
                      ? "More allocated than received"
                      : unallocatedPaisa > 0
                        ? "Left over, will be held as credit"
                        : "Fully allocated"}
                  </span>
                  <span className="tnum">{exactMoney((Math.abs(unallocatedPaisa) / 100).toFixed(2))}</span>
                </div>
              )}
            </div>
          )}

          <Field label="Notes" className="mt-4">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          </>}
        </>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
