"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  DataTable,
  DetailList,
  Drawer,
  EmptyState,
  Field,
  FileDrop,
  Money,
  RadioGroup,
  SectionTitle,
  Select,
  StepRail,
  SuccessPanel,
  Textarea,
  Toast,
  useToast,
} from "@/components/admin/ui";
import { Can, useCan } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate, money } from "@/lib/format";
import { checkoutPreviewAction, checkoutResidentAction, uploadDocumentAction } from "@/server/actions/residents";

/* ==========================================================================
   CHECK-OUT

   The removal flow the brief specifies:
     resident -> remarks -> supporting proof -> outstanding balance -> confirm

   Nothing is deleted. The stay closes, the bed frees, and every invoice,
   payment and attendance record stays exactly where it was.
   ========================================================================== */

const STEPS = ["Resident", "Reason & proof", "Balance", "Confirm"];

const BED_AFTER = [
  { value: "BED_STRIPPED", label: "Stripped - linen removed, needs a clean" },
  { value: "DIRTY", label: "Dirty - needs a clean before reletting" },
  { value: "AVAILABLE", label: "Available - already clean and ready" },
  { value: "MAINTENANCE_REQUIRED", label: "Maintenance required - something needs fixing" },
];

export default function CheckInOutPanel({ stays }) {
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState(null);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [proofName, setProofName] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const canCheckoutWithDues = useCan("residents.resident.checkout_with_dues");

  async function begin(stay) {
    setSelected(stay);
    setStep(0);
    setDone(null);
    setError(null);
    setPreview(null);
    setForm({
      checkoutDate: new Date().toISOString().slice(0, 10),
      remarks: "",
      proofFileId: "",
      outstandingHandling: "NONE",
      bedStatusAfter: "BED_STRIPPED",
    });

    const result = await checkoutPreviewAction(stay.id);
    if (result.ok) setPreview(result.data);
    else pushToast({ tone: "bad", message: result.error.message });
  }

  async function uploadProof(file) {
    setUploading(true);
    const body = new FormData();
    body.set("file", file);
    body.set("kind", "REMOVAL_PROOF");
    const result = await uploadDocumentAction(body);
    setUploading(false);
    if (result.ok) {
      setForm((f) => ({ ...f, proofFileId: result.data.id }));
      setProofName(result.data.name);
    } else {
      pushToast({ tone: "bad", message: result.error.message });
    }
  }

  function close() {
    setSelected(null);
    setPreview(null);
    setForm(null);
    setDone(null);
    setError(null);
    setStep(0);
    setProofName(null);
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await checkoutResidentAction({
        stayId: selected.id,
        checkoutDate: form.checkoutDate,
        remarks: form.remarks,
        proofFileId: form.proofFileId || undefined,
        outstandingHandling: form.outstandingHandling,
        bedStatusAfter: form.bedStatusAfter,
      });
      if (result.ok) {
        setDone(result.data);
        setStep(STEPS.length);
      } else {
        setError(result.error);
      }
    });
  }

  const columns = [
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.residentName}</span>
          <span className="ml-2 text-xs text-muted">{row.residentCode}</span>
        </div>
      ),
    },
    {
      key: "roomNumber",
      label: "Bed",
      render: (row) =>
        row.roomNumber ? (
          <span className="tnum text-xs">
            Room {row.roomNumber} · {row.bedLabel}
          </span>
        ) : (
          <span className="text-xs text-faint">Not allocated</span>
        ),
    },
    {
      key: "admissionDate",
      label: "Admitted",
      sortValue: (row) => new Date(row.admissionDate).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(toIso(row.admissionDate))}</span>,
    },
    {
      key: "outstanding",
      label: "Outstanding",
      sortValue: (row) => Number(row.outstanding),
      render: (row) =>
        Number(row.outstanding) > 0 ? (
          <Money value={Number(row.outstanding)} tone="bad" exact />
        ) : (
          <Badge tone="ok">Settled</Badge>
        ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end">
          <Can do="residents.resident.checkout">
            <Button size="sm" variant="outline" icon="glyph-LogOut" onClick={() => begin(row)}>
              Check out
            </Button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <Card padded={false}>
        <DataTable
          title="Residents in house"
          rows={stays}
          columns={columns}
          searchable
          searchKeys={["residentName", "residentCode", "roomNumber", "residentPhone"]}
          searchPlaceholder="Name, code, room or phone…"
          exportable
          pageSize={15}
          empty={
            <EmptyState
              icon="glyph-UserCheck"
              title="Nobody is currently in house"
              hint="Residents appear here once they are admitted through the admission wizard."
            />
          }
        />
      </Card>

      <Drawer
        open={Boolean(selected)}
        onClose={close}
        title={done ? "Checked out" : `Check out ${selected?.residentName ?? ""}`}
        subtitle={!done && selected ? `${selected.residentCode} · stay ${selected.code}` : undefined}
        width="max-w-xl"
        footer={
          done ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={step === 0 ? close : () => setStep((s) => s - 1)} disabled={pending}>
                {step === 0 ? "Cancel" : "Back"}
              </Button>
              {step < STEPS.length - 1 ? (
                <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance(step, form, preview, canCheckoutWithDues)}>
                  Continue
                </Button>
              ) : (
                <Button variant="danger" onClick={submit} disabled={pending}>
                  {pending ? "Checking out…" : "Confirm checkout"}
                </Button>
              )}
            </>
          )
        }
      >
        {!preview && !done && (
          <p className="py-8 text-center text-sm text-muted">
            <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
            Loading the resident&apos;s account…
          </p>
        )}

        {done && (
          <SuccessPanel
            title={`${done.resident.fullName} has been checked out`}
            message={
              done.bed
                ? `Bed ${done.bed.label} in room ${done.bed.roomNumber} is now ${done.bed.statusAfter
                    .toLowerCase()
                    .replace(/_/g, " ")} and a turnover clean has been queued.`
                : "The stay has been closed."
            }
          >
            <div className="mx-auto max-w-sm text-left">
              <DetailList
                cols={1}
                items={[
                  { label: "Stay", value: done.stay.code },
                  { label: "Checked out", value: fmtDate(toIso(done.stay.checkoutDate)) },
                  {
                    label: "Balance at checkout",
                    value: Number(done.outstanding) > 0 ? `${money(done.outstanding)} still owing` : "Settled in full",
                  },
                ]}
              />
              {done.checkedOutWithDues && (
                <p className="mt-3 flex items-start gap-2 rounded-lg bg-warn-soft px-3 py-2.5 text-xs leading-relaxed text-warn">
                  <Glyph className="glyph-TriangleAlert mt-0.5" />
                  They left with money owing. The balance stays on their account and remains collectable.
                </p>
              )}
            </div>
          </SuccessPanel>
        )}

        {preview && !done && (
          <div className="space-y-5">
            <StepRail steps={STEPS} current={step} onJump={(i) => setStep(i)} />

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-lg bg-bad-soft px-3 py-2.5 text-xs leading-relaxed text-bad">
                <Glyph className="glyph-CircleAlert mt-0.5" />
                {error.message}
              </p>
            )}

            {/* --- 1. resident --- */}
            {step === 0 && (
              <div className="space-y-4">
                <SectionTitle title="Who is leaving" />
                <DetailList
                  cols={2}
                  items={[
                    { label: "Resident", value: preview.resident.fullName },
                    { label: "Code", value: preview.resident.code },
                    { label: "Phone", value: preview.resident.phone },
                    { label: "Admitted", value: fmtDate(toIso(preview.stay.admissionDate)) },
                    {
                      label: "Bed",
                      value: preview.bed ? `Room ${preview.bed.roomNumber} · ${preview.bed.label}` : "Not allocated",
                    },
                    { label: "Monthly rent", value: money(preview.stay.monthlyRent) },
                  ]}
                />
                <Field label="Checkout date" required>
                  <input
                    type="date"
                    value={form.checkoutDate}
                    onChange={(e) => setForm({ ...form, checkoutDate: e.target.value })}
                    className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
                  />
                </Field>
              </div>
            )}

            {/* --- 2. remarks & proof --- */}
            {step === 1 && (
              <div className="space-y-4">
                <SectionTitle title="Reason and supporting proof" subtitle="Kept permanently on the resident's record" />
                <Field label="Remarks" required hint="Why are they leaving? At least a sentence.">
                  <Textarea
                    rows={4}
                    maxLength={2000}
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    placeholder="e.g. Course completed, returning to Pokhara. Room inspected, no damage."
                  />
                </Field>
                <Field
                  label="Supporting document"
                  hint="Clearance slip, handover note or written request. Optional but recommended."
                >
                  <FileDrop
                    label="Choose the clearance document"
                    fileName={proofName}
                    busy={uploading}
                    onSelect={uploadProof}
                    onClear={() => {
                      setForm({ ...form, proofFileId: "" });
                      setProofName(null);
                    }}
                  />
                </Field>
              </div>
            )}

            {/* --- 3. balance --- */}
            {step === 2 && (
              <div className="space-y-4">
                <SectionTitle title="Outstanding balance" />
                {preview.hasOutstanding ? (
                  <>
                    <div className="rounded-xl border border-bad/30 bg-bad-soft p-4">
                      <p className="text-xs font-semibold tracking-normal text-bad">Still owing</p>
                      <p className="tnum mt-1 text-2xl font-bold text-bad">{exactMoney(preview.outstanding)}</p>
                      <ul className="mt-3 space-y-1.5 border-t border-bad/20 pt-3">
                        {preview.openInvoices.map((inv) => (
                          <li key={inv.id} className="flex items-center justify-between gap-3 text-xs">
                            <span className="text-ink-2">
                              {inv.number} · due {fmtDate(toIso(inv.dueDate))}
                            </span>
                            <span className="tnum font-semibold text-bad">{exactMoney(inv.balance)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <RadioGroup
                      stacked
                      value={form.outstandingHandling}
                      onChange={(v) => setForm({ ...form, outstandingHandling: v })}
                      options={[
                        {
                          value: "RECOVER",
                          label: "Recover the money first",
                          hint: "Record the payment in Billing, then come back. Checkout will refuse while a balance remains.",
                        },
                        {
                          value: "CONTINUE_WITH_DUE",
                          label: "Continue with the balance outstanding",
                          hint: canCheckoutWithDues
                            ? "The debt stays on their account and remains collectable. This is recorded against your name."
                            : "You do not have permission to do this. A warden or super admin must approve it.",
                          disabled: !canCheckoutWithDues,
                        },
                      ]}
                    />

                    {Number(preview.depositRefundable) > 0 && (
                      <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
                        <Glyph className="glyph-Info mt-0.5 text-brand" />
                        A refundable deposit of {money(preview.depositRefundable)} is held against this stay. Settle it
                        as a refund in Billing — it is not netted off automatically.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="rounded-xl border border-ok/30 bg-ok-soft p-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-ok">
                      <Glyph className="glyph-CircleCheck" />
                      The account is settled in full
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                      Nothing is outstanding, so this resident can be checked out straight away.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* --- 4. confirm --- */}
            {step === 3 && (
              <div className="space-y-4">
                <SectionTitle title="Confirm" subtitle="Check this over before closing the stay" />
                <DetailList
                  cols={2}
                  items={[
                    { label: "Resident", value: preview.resident.fullName },
                    { label: "Checkout date", value: fmtDate(form.checkoutDate) },
                    {
                      label: "Bed released",
                      value: preview.bed ? `Room ${preview.bed.roomNumber} · ${preview.bed.label}` : "None",
                    },
                    {
                      label: "Balance",
                      value: preview.hasOutstanding ? `${money(preview.outstanding)} owing` : "Settled",
                    },
                  ]}
                />
                <Field label="Leave the bed as" hint="Housekeeping picks this up as a turnover task">
                  <Select
                    value={form.bedStatusAfter}
                    onChange={(v) => setForm({ ...form, bedStatusAfter: v })}
                    options={BED_AFTER}
                  />
                </Field>
                <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
                  <Glyph className="glyph-ShieldCheck mr-1.5 text-brand" />
                  The resident record is <strong>not</strong> deleted. Their invoices, payments, attendance and documents
                  are all preserved, and they can be re-admitted later.
                </p>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <Toast toast={toast} />
    </>
  );
}

function canAdvance(step, form, preview, canCheckoutWithDues) {
  if (!form || !preview) return false;
  if (step === 0) return Boolean(form.checkoutDate);
  if (step === 1) return form.remarks.trim().length >= 5;
  if (step === 2) {
    if (!preview.hasOutstanding) return true;
    return form.outstandingHandling === "CONTINUE_WITH_DUE" && canCheckoutWithDues;
  }
  return true;
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
