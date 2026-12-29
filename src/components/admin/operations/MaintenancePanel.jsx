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
import { createMaintenanceAction, transitionMaintenanceAction } from "@/server/actions/operations";

/* Maintenance work. Status moves along a defined path — a job cannot be
   completed without recording what was actually done. */

const STATUS_TONE = {
  REQUESTED: "slate",
  SCHEDULED: "info",
  IN_PROGRESS: "warn",
  ON_HOLD: "bad",
  COMPLETED: "ok",
  CANCELLED: "slate",
};

const ORIGIN_LABEL = {
  COMPLAINT: "From a complaint",
  ROOM_INSPECTION: "Room inspection",
  DAMAGED_FURNITURE: "Damaged furniture",
  HOUSEKEEPING: "Housekeeping",
  MANUAL: "Raised manually",
};

const NEXT_ACTIONS = {
  REQUESTED: [{ status: "SCHEDULED", label: "Schedule" }, { status: "IN_PROGRESS", label: "Start" }],
  SCHEDULED: [{ status: "IN_PROGRESS", label: "Start" }, { status: "ON_HOLD", label: "Hold" }],
  IN_PROGRESS: [{ status: "COMPLETED", label: "Complete" }, { status: "ON_HOLD", label: "Hold" }],
  ON_HOLD: [{ status: "IN_PROGRESS", label: "Resume" }],
  COMPLETED: [],
  CANCELLED: [],
};

const today = () => new Date().toISOString().slice(0, 10);

export default function MaintenancePanel({ requests, staff, rooms }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [transitioning, setTransitioning] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const open = requests.filter((r) => !["COMPLETED", "CANCELLED"].includes(r.status));
  const spend = requests.reduce((t, r) => t + Number(r.actualCost ?? 0), 0);

  function move(request, status, extra = {}) {
    startTransition(async () => {
      const result = await transitionMaintenanceAction({ maintenanceRequestId: request.id, status, ...extra });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Moved to ${status.toLowerCase().replace(/_/g, " ")}.` });
        setTransitioning(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "code",
      label: "Job",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.title}</span>
          <span className="block text-xs text-muted">
            {row.code}
            {row.roomNumber && ` · room ${row.roomNumber}`}
          </span>
        </div>
      ),
    },
    {
      key: "origin",
      label: "Source",
      render: (row) => (
        <div>
          <span className="text-xs text-muted">{ORIGIN_LABEL[row.origin]}</span>
          {row.complaintCode && <span className="block text-caption text-faint">{row.complaintCode}</span>}
        </div>
      ),
    },
    {
      key: "priority",
      label: "Priority",
      render: (row) => (
        <Badge tone={row.priority === "URGENT" ? "bad" : row.priority === "HIGH" ? "warn" : "slate"}>
          {row.priority.toLowerCase()}
        </Badge>
      ),
    },
    {
      key: "assignedToName",
      label: "Assigned",
      render: (row) => <span className="text-xs">{row.assignedToName ?? <span className="text-faint">Unassigned</span>}</span>,
    },
    {
      key: "scheduledFor",
      label: "Scheduled",
      sortValue: (row) => (row.scheduledFor ? new Date(row.scheduledFor).getTime() : 0),
      render: (row) => <span className="text-xs">{row.scheduledFor ? fmtDate(toIso(row.scheduledFor)) : "—"}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>
          {row.onHoldReason && <span className="mt-1 block max-w-[160px] truncate text-caption text-muted">{row.onHoldReason}</span>}
        </div>
      ),
    },
    {
      key: "actualCost",
      label: "Cost",
      render: (row) => (
        <span className="tnum text-xs text-muted">
          {row.actualCost ? exactMoney(row.actualCost) : row.estimatedCost ? `est. ${exactMoney(row.estimatedCost)}` : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="maintenance.request.manage">
            {NEXT_ACTIONS[row.status].map((action) => (
              <Button
                key={action.status}
                size="sm"
                variant={action.status === "COMPLETED" ? "okOutline" : "outline"}
                disabled={pending}
                onClick={() =>
                  ["COMPLETED", "ON_HOLD"].includes(action.status)
                    ? setTransitioning({ request: row, status: action.status })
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
        <MiniStat label="Open jobs" value={open.length} tone={open.length ? "warn" : "ok"} icon="glyph-Wrench" />
        <MiniStat label="On hold" value={requests.filter((r) => r.status === "ON_HOLD").length} tone="bad" icon="glyph-Pause" />
        <MiniStat label="Completed" value={requests.filter((r) => r.status === "COMPLETED").length} tone="ok" icon="glyph-CircleCheck" />
        <MiniStat label="Spend recorded" value={money(spend.toFixed(2), { compact: true })} tone="violet" icon="glyph-Banknote" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Maintenance"
          rows={requests}
          columns={columns}
          searchable
          searchKeys={["code", "title", "roomNumber", "assignedToName"]}
          searchPlaceholder="Job, room or staff…"
          exportable
          pageSize={20}
          empty={
            <EmptyState icon="glyph-Wrench" title="No maintenance jobs" hint="Raise work directly, or let a complaint create it.">
              <Can do="maintenance.request.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Raise a job
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="maintenance.request.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Raise job
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateModal
        open={creating}
        onClose={() => setCreating(false)}
        staff={staff}
        rooms={rooms}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <TransitionModal target={transitioning} onClose={() => setTransitioning(null)} onConfirm={move} pending={pending} />

      <Toast toast={toast} />
    </>
  );
}

function CreateModal({ open, onClose, staff, rooms, onDone }) {
  const [form, setForm] = useState({
    roomId: "",
    origin: "MANUAL",
    priority: "MEDIUM",
    title: "",
    description: "",
    assignedToId: "",
    scheduledFor: "",
    estimatedCost: "",
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createMaintenanceAction({
        roomId: form.roomId || undefined,
        origin: form.origin,
        priority: form.priority,
        title: form.title,
        description: form.description,
        assignedToId: form.assignedToId || undefined,
        scheduledFor: form.scheduledFor || undefined,
        estimatedCost: form.estimatedCost || undefined,
      });
      if (result.ok) {
        setForm({ ...form, title: "", description: "", estimatedCost: "" });
        onDone(`Maintenance ${result.data.code} raised.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Raise a maintenance job"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.title.trim().length < 3 || form.description.trim().length < 5}>
            {pending ? "Raising…" : "Raise job"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Title" required>
        <Input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Replace corridor light fitting" />
      </Field>
      <Field label="Description" required>
        <Textarea rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormRow cols={3}>
        <Field label="Room">
          <Select
            value={form.roomId}
            onChange={(v) => set({ roomId: v })}
            options={[{ value: "", label: "Property-wide" }, ...rooms.map((r) => ({ value: r.id, label: `Room ${r.number}` }))]}
          />
        </Field>
        <Field label="Source">
          <Select
            value={form.origin}
            onChange={(v) => set({ origin: v })}
            options={Object.entries(ORIGIN_LABEL).map(([value, label]) => ({ value, label }))}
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
      <FormRow cols={3}>
        <Field label="Assign to">
          <Select
            value={form.assignedToId}
            onChange={(v) => set({ assignedToId: v })}
            options={[{ value: "", label: "Unassigned" }, ...staff.map((s) => ({ value: s.id, label: s.fullName }))]}
          />
        </Field>
        <Field label="Scheduled for">
          <input
            type="date"
            value={form.scheduledFor}
            onChange={(e) => set({ scheduledFor: e.target.value })}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
        <Field label="Estimated cost">
          <Input value={form.estimatedCost} onChange={(e) => set({ estimatedCost: e.target.value })} inputMode="decimal" />
        </Field>
      </FormRow>
    </Modal>
  );
}

function TransitionModal({ target, onClose, onConfirm, pending }) {
  const [text, setText] = useState("");
  const [cost, setCost] = useState("");

  const completing = target?.status === "COMPLETED";

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={completing ? "Complete this job" : "Put this job on hold"}
      subtitle={target ? target.request.title : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onConfirm(
                target.request,
                target.status,
                completing ? { resolution: text, actualCost: cost || undefined } : { onHoldReason: text }
              );
              setText("");
              setCost("");
            }}
            disabled={pending || text.trim().length < 3}
          >
            {pending ? "Saving…" : completing ? "Complete" : "Hold"}
          </Button>
        </>
      }
    >
      <Field label={completing ? "What was done?" : "What is it waiting on?"} required>
        <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {completing && (
        <Field label="Actual cost" hint="What it really came to">
          <Input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
        </Field>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
