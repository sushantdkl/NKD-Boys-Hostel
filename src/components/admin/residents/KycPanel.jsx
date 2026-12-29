"use client";

import React, { useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Field,
  KpiRow,
  MiniStat,
  Modal,
  Textarea,
  Toast,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { fmtDate } from "@/lib/format";
import { verifyDocumentAction } from "@/server/actions/residents";

/* Document verification. Nothing is deleted here either: a rejected document
   keeps its record and its reason, so the decision is auditable. */

const TONE = { PENDING: "warn", VERIFIED: "ok", REJECTED: "bad", EXPIRED: "slate" };

export default function KycPanel({ documents }) {
  const [approving, setApproving] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const counts = documents.reduce(
    (acc, d) => ({ ...acc, [d.verificationStatus]: (acc[d.verificationStatus] ?? 0) + 1 }),
    {}
  );

  function decide(documentId, decision, why) {
    startTransition(async () => {
      const result = await verifyDocumentAction({ documentId, decision, reason: why });
      if (result.ok) {
        pushToast({
          tone: decision === "VERIFIED" ? "ok" : "bad",
          message: decision === "VERIFIED" ? "Document verified." : "Document rejected.",
        });
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
      setApproving(null);
      setRejecting(null);
      setReason("");
    });
  }

  const columns = [
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div>
          <span className="block font-semibold text-ink">{row.residentName}</span>
          <span className="block text-xs text-muted">
            {row.residentCode ?? "—"}
            {row.isGuardianDocument && " · guardian"}
          </span>
        </div>
      ),
    },
    {
      key: "kind",
      label: "Document",
      render: (row) => (
        <div>
          <span className="block text-body text-ink">{row.kind.toLowerCase().replace(/_/g, " ")}</span>
          {row.identificationNumber && (
            <span className="block text-xs text-muted">
              {(row.identificationType || "").toLowerCase().replace(/_/g, " ")} {maskId(row.identificationNumber)}
            </span>
          )}
        </div>
      ),
    },
    { key: "fileName", label: "File", render: (row) => <span className="text-xs text-muted">{row.fileName}</span> },
    {
      key: "createdAt",
      label: "Uploaded",
      sortValue: (row) => new Date(row.createdAt).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(toIso(row.createdAt))}</span>,
    },
    {
      key: "verificationStatus",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={TONE[row.verificationStatus]}>{row.verificationStatus.toLowerCase()}</Badge>
          {row.rejectionReason && (
            <span className="mt-1 block max-w-[200px] truncate text-caption text-muted" title={row.rejectionReason}>
              {row.rejectionReason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) =>
        row.verificationStatus === "PENDING" ? (
          <div className="flex justify-end gap-1.5">
            <Can do="residents.document.verify">
              <Button size="sm" variant="okOutline" icon="glyph-Check" onClick={() => setApproving(row)}>
                Verify
              </Button>
              <Button size="sm" variant="dangerOutline" icon="glyph-X" onClick={() => setRejecting(row)}>
                Reject
              </Button>
            </Can>
          </div>
        ) : (
          <span className="block text-right text-caption text-faint">
            {row.verifiedByName ? `by ${row.verifiedByName}` : ""}
          </span>
        ),
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Awaiting verification" value={counts.PENDING ?? 0} tone="warn" icon="glyph-Hourglass" />
        <MiniStat label="Verified" value={counts.VERIFIED ?? 0} tone="ok" icon="glyph-CircleCheck" />
        <MiniStat label="Rejected" value={counts.REJECTED ?? 0} tone="bad" icon="glyph-CircleX" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Documents & KYC"
          rows={documents}
          columns={columns}
          searchable
          searchKeys={["residentName", "residentCode", "fileName", "identificationNumber"]}
          searchPlaceholder="Resident, code or document number…"
          exportable
          pageSize={20}
          empty={
            <EmptyState
              icon="glyph-IdCard"
              title="No documents uploaded yet"
              hint="Identification uploaded during admission lands here for verification."
            />
          }
        />
      </Card>

      <ConfirmDialog pending={pending}
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        onConfirm={() => decide(approving.id, "VERIFIED")}
        title="Verify this document?"
        message={
          approving
            ? `Confirm that the ${approving.kind.toLowerCase().replace(/_/g, " ")} for ${approving.residentName} has been checked against the original.`
            : ""
        }
        confirmLabel="Yes, verify"
        tone="primary"
      />

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Reject this document"
        subtitle={rejecting ? `${rejecting.kind.toLowerCase().replace(/_/g, " ")} for ${rejecting.residentName}` : undefined}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={reason.trim().length < 3 || pending}
              onClick={() => decide(rejecting.id, "REJECTED", reason.trim())}
            >
              {pending ? "Rejecting…" : "Reject document"}
            </Button>
          </>
        }
      >
        <Field label="Reason" required hint="Shown to whoever re-uploads, and kept on the record">
          <Textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Photo is too blurred to read the number."
          />
        </Field>
      </Modal>

      <Toast toast={toast} />
    </>
  );
}

/** Identification numbers are sensitive; show only the last four digits. */
function maskId(value) {
  const text = String(value);
  if (text.length <= 4) return text;
  return `${"*".repeat(Math.max(0, text.length - 4))}${text.slice(-4)}`;
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
