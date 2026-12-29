"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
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
  SectionTitle,
  Select,
  Textarea,
  Timeline,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate } from "@/lib/format";
import { createComplaintAction, transitionComplaintAction } from "@/server/actions/operations";

/* The complaint lifecycle, enforced. The buttons offered on a row are exactly
   the transitions the server will accept — so the UI cannot suggest something
   that is about to be refused. */

const STATUS_TONE = {
  OPEN: "bad",
  ASSIGNED: "info",
  IN_PROGRESS: "warn",
  WAITING: "warn",
  RESOLVED: "ok",
  CLOSED: "slate",
  CANCELLED: "slate",
};

const NEXT_ACTIONS = {
  OPEN: [{ status: "ASSIGNED", label: "Assign" }, { status: "IN_PROGRESS", label: "Start" }],
  ASSIGNED: [{ status: "IN_PROGRESS", label: "Start" }, { status: "WAITING", label: "Waiting" }, { status: "RESOLVED", label: "Resolve" }],
  IN_PROGRESS: [{ status: "WAITING", label: "Waiting" }, { status: "RESOLVED", label: "Resolve" }],
  WAITING: [{ status: "IN_PROGRESS", label: "Resume" }, { status: "RESOLVED", label: "Resolve" }],
  RESOLVED: [{ status: "CLOSED", label: "Close" }, { status: "IN_PROGRESS", label: "Reopen" }],
  CLOSED: [],
  CANCELLED: [],
};

const CATEGORIES = [
  "ELECTRICAL",
  "PLUMBING",
  "FURNITURE",
  "CLEANLINESS",
  "INTERNET",
  "FOOD",
  "SECURITY",
  "NOISE",
  "STAFF",
  "OTHER",
];

export default function ComplaintsPanel({ complaints, residents, rooms, staff, hostelId }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState(null);
  const [transitioning, setTransitioning] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const open = complaints.filter((c) => ["OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING"].includes(c.status));
  const urgent = open.filter((c) => c.priority === "URGENT" || c.priority === "HIGH");
  const stale = open.filter((c) => c.ageDays > 7);

  function move(complaint, status, extra = {}) {
    startTransition(async () => {
      const result = await transitionComplaintAction({ complaintId: complaint.id, status, ...extra });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Moved to ${status.toLowerCase().replace(/_/g, " ")}.` });
        setTransitioning(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "title",
      label: "Complaint",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.title}</span>
          <span className="block text-xs text-muted">
            {row.code} · {row.category.toLowerCase()}
            {row.roomNumber && ` · room ${row.roomNumber}`}
          </span>
        </div>
      ),
    },
    {
      key: "residentName",
      label: "From",
      render: (row) => <span className="text-xs">{row.residentName ?? <span className="text-faint">Staff-raised</span>}</span>,
    },
    {
      key: "priority",
      label: "Priority",
      sortValue: (row) => ["LOW", "MEDIUM", "HIGH", "URGENT"].indexOf(row.priority),
      render: (row) => (
        <Badge tone={row.priority === "URGENT" ? "bad" : row.priority === "HIGH" ? "warn" : "slate"}>
          {row.priority.toLowerCase()}
        </Badge>
      ),
    },
    {
      key: "assignedToName",
      label: "Assigned",
      render: (row) => <span className="text-xs">{row.assignedToName ?? <span className="text-faint">Nobody</span>}</span>,
    },
    {
      key: "ageDays",
      label: "Age",
      sortValue: (row) => row.ageDays,
      render: (row) => (
        <span className={`text-xs ${row.ageDays > 7 && !["CLOSED", "RESOLVED"].includes(row.status) ? "font-semibold text-bad" : "text-muted"}`}>
          {row.ageDays}d
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>
          {row.waitingReason && <span className="mt-1 block max-w-[150px] truncate text-caption text-muted">{row.waitingReason}</span>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="complaints.complaint.manage">
            {NEXT_ACTIONS[row.status].slice(0, 2).map((action) => (
              <Button
                key={action.status}
                size="sm"
                variant={action.status === "RESOLVED" ? "okOutline" : "outline"}
                disabled={pending}
                onClick={() =>
                  ["RESOLVED", "WAITING", "ASSIGNED"].includes(action.status)
                    ? setTransitioning({ complaint: row, status: action.status })
                    : move(row, action.status)
                }
              >
                {action.label}
              </Button>
            ))}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Open" value={open.length} tone={open.length ? "bad" : "ok"} icon="glyph-CircleAlert" />
        <MiniStat label="High priority" value={urgent.length} tone={urgent.length ? "warn" : "ok"} icon="glyph-Flame" />
        <MiniStat label="Over a week old" value={stale.length} tone={stale.length ? "bad" : "ok"} icon="glyph-Clock" />
        <MiniStat label="Resolved" value={complaints.filter((c) => ["RESOLVED", "CLOSED"].includes(c.status)).length} tone="ok" icon="glyph-CircleCheck" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Complaints"
          rows={complaints}
          columns={columns}
          searchable
          searchKeys={["code", "title", "residentName", "roomNumber", "category"]}
          searchPlaceholder="Code, title, resident or room…"
          exportable
          showPageSize
          pageSize={20}
          onRowClick={setDetail}
          empty={
            <EmptyState icon="glyph-MessageSquareMore" title="No complaints logged" hint="Nothing has been reported yet.">
              <Can do="complaints.complaint.create">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Log a complaint
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="complaints.complaint.create">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Log complaint
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.title}
        subtitle={detail ? `${detail.code} · ${detail.category.toLowerCase()}` : undefined}
        width="max-w-xl"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={STATUS_TONE[detail.status]}>{detail.status.toLowerCase().replace(/_/g, " ")}</Badge>
              <Badge tone={detail.priority === "URGENT" ? "bad" : "slate"}>{detail.priority.toLowerCase()}</Badge>
              {detail.ageDays > 7 && !["CLOSED", "RESOLVED"].includes(detail.status) && (
                <Badge tone="bad">{detail.ageDays} days old</Badge>
              )}
            </div>

            <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-body leading-relaxed text-ink-2">
              {detail.description}
            </p>

            <DetailList
              cols={2}
              items={[
                { label: "From", value: detail.residentName ?? "Staff-raised" },
                { label: "Room", value: detail.roomNumber ? `Room ${detail.roomNumber}` : "—" },
                { label: "Logged", value: fmtDate(toIso(detail.createdAt)) },
                { label: "Logged by", value: detail.createdByName ?? "—" },
                { label: "Assigned to", value: detail.assignedToName ?? "Nobody" },
                ...(detail.cost ? [{ label: "Cost", value: exactMoney(detail.cost) }] : []),
              ]}
            />

            <Timeline
              items={[
                { title: "Logged", time: fmtDate(toIso(detail.createdAt)), tone: "slate" },
                ...(detail.assignedAt ? [{ title: "Assigned", time: fmtDate(toIso(detail.assignedAt)), tone: "info" }] : []),
                ...(detail.resolvedAt
                  ? [{ title: "Resolved", time: fmtDate(toIso(detail.resolvedAt)), text: detail.resolution, tone: "ok" }]
                  : []),
                ...(detail.closedAt ? [{ title: "Closed", time: fmtDate(toIso(detail.closedAt)), tone: "slate" }] : []),
              ]}
            />

            {detail.maintenance.length > 0 && (
              <div>
                <SectionTitle title="Maintenance raised from this" />
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {detail.maintenance.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-body">
                      <span className="text-ink">{m.code}</span>
                      <Badge tone={m.status === "COMPLETED" ? "ok" : "warn"}>{m.status.toLowerCase().replace(/_/g, " ")}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <CreateModal
        open={creating}
        onClose={() => setCreating(false)}
        residents={residents}
        rooms={rooms}
        hostelId={hostelId}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <TransitionModal
        target={transitioning}
        staff={staff}
        onClose={() => setTransitioning(null)}
        onConfirm={move}
        pending={pending}
      />

      <Toast toast={toast} />
    </>
  );
}

function CreateModal({ open, onClose, residents, rooms, hostelId, onDone }) {
  const [form, setForm] = useState({ residentId: "", roomId: "", category: "OTHER", priority: "MEDIUM", title: "", description: "" });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createComplaintAction({
        hostelId,
        residentId: form.residentId || undefined,
        roomId: form.roomId || undefined,
        category: form.category,
        priority: form.priority,
        title: form.title,
        description: form.description,
        attachmentFileIds: [],
      });
      if (result.ok) {
        setForm({ ...form, title: "", description: "" });
        onDone(`Complaint ${result.data.code} logged.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log a complaint"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !hostelId || form.title.trim().length < 3 || form.description.trim().length < 5}>
            {pending ? "Logging…" : "Log complaint"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Title" required>
        <Input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. No hot water on the third floor" />
      </Field>
      <Field label="Description" required>
        <Textarea rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormRow cols={2}>
        <Field label="Category" required>
          <Select
            value={form.category}
            onChange={(v) => set({ category: v })}
            options={CATEGORIES.map((c) => ({ value: c, label: c.toLowerCase() }))}
          />
        </Field>
        <Field label="Priority">
          <Select
            value={form.priority}
            onChange={(v) => set({ priority: v })}
            options={["LOW", "MEDIUM", "HIGH", "URGENT"].map((p) => ({ value: p, label: p.toLowerCase() }))}
          />
        </Field>
      </FormRow>
      <FormRow cols={2}>
        <Field label="Resident" hint="Leave blank if staff raised it">
          <Select
            value={form.residentId}
            onChange={(v) => set({ residentId: v })}
            options={[{ value: "", label: "Staff-raised" }, ...residents.map((r) => ({ value: r.id, label: r.fullName }))]}
          />
        </Field>
        <Field label="Room">
          <Select
            value={form.roomId}
            onChange={(v) => set({ roomId: v })}
            options={[{ value: "", label: "Not room-specific" }, ...rooms.map((r) => ({ value: r.id, label: `Room ${r.number}` }))]}
          />
        </Field>
      </FormRow>
    </Modal>
  );
}

function TransitionModal({ target, staff, onClose, onConfirm, pending }) {
  const [text, setText] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [cost, setCost] = useState("");

  const status = target?.status;
  const resolving = status === "RESOLVED";
  const assigning = status === "ASSIGNED";

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={resolving ? "Resolve this complaint" : assigning ? "Assign this complaint" : "What is it waiting on?"}
      subtitle={target ? target.complaint.title : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onConfirm(
                target.complaint,
                status,
                resolving
                  ? { resolution: text, cost: cost || undefined }
                  : assigning
                    ? { assignedToId: assignedToId || undefined }
                    : { waitingReason: text }
              );
              setText("");
              setCost("");
              setAssignedToId("");
            }}
            disabled={pending || (assigning ? !assignedToId : text.trim().length < 3)}
          >
            {pending ? "Saving…" : "Confirm"}
          </Button>
        </>
      }
    >
      {assigning ? (
        <Field label="Assign to" required>
          <Select
            value={assignedToId}
            onChange={setAssignedToId}
            options={[{ value: "", label: "Choose…" }, ...staff.map((s) => ({ value: s.id, label: `${s.fullName} — ${s.designation}` }))]}
          />
        </Field>
      ) : (
        <>
          <Field label={resolving ? "How was it resolved?" : "What is it waiting on?"} required>
            <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {resolving && (
            <Field label="Cost" hint="If fixing it cost anything">
              <Input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
            </Field>
          )}
        </>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
