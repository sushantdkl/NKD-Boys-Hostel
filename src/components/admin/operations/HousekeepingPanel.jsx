"use client";

import { Glyph } from "@/components/admin/Glyph";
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
import { fmtDate } from "@/lib/format";
import {
  createHousekeepingTaskAction,
  generateDailyTasksAction,
  transitionHousekeepingAction,
} from "@/server/actions/operations";

/* Cleaning tasks. The transition that matters is COMPLETED, because that is
   where housekeeping hands a bed back to the bed map. */

const STATUS_TONE = {
  PENDING: "slate",
  ASSIGNED: "info",
  IN_PROGRESS: "warn",
  COMPLETED: "ok",
  VERIFIED: "ok",
  SKIPPED: "bad",
};

const TYPES = [
  { value: "DAILY_CLEAN", label: "Daily clean" },
  { value: "DEEP_CLEAN", label: "Deep clean" },
  { value: "BED_STRIP", label: "Strip bed" },
  { value: "LINEN_CHANGE", label: "Change linen" },
  { value: "CHECKOUT_CLEAN", label: "Checkout turnover" },
  { value: "INSPECTION", label: "Inspection" },
];

const BED_AFTER = [
  { value: "AVAILABLE", label: "Available — ready to let" },
  { value: "DIRTY", label: "Still dirty" },
  { value: "BED_STRIPPED", label: "Stripped" },
  { value: "MAINTENANCE_REQUIRED", label: "Needs repair" },
];

const today = () => new Date().toISOString().slice(0, 10);

export default function HousekeepingPanel({ tasks, summary, staff, rooms, hostelId }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [completing, setCompleting] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  function move(task, status, extra = {}) {
    startTransition(async () => {
      const result = await transitionHousekeepingAction({ taskId: task.id, status, ...extra });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Task ${status.toLowerCase().replace(/_/g, " ")}.` });
        setCompleting(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "roomNumber",
      label: "Where",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.roomNumber ? `Room ${row.roomNumber}` : "Property-wide"}</span>
          {row.bedLabel && <span className="block text-xs text-muted">Bed {row.bedLabel}</span>}
        </div>
      ),
    },
    {
      key: "type",
      label: "Task",
      render: (row) => <Badge tone="slate">{row.type.toLowerCase().replace(/_/g, " ")}</Badge>,
    },
    {
      key: "assignedToName",
      label: "Assigned",
      render: (row) => <span className="text-xs">{row.assignedToName ?? <span className="text-faint">Unassigned</span>}</span>,
    },
    {
      key: "scheduledFor",
      label: "Due",
      sortValue: (row) => new Date(row.scheduledFor).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(toIso(row.scheduledFor))}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>
          {row.skipReason && <span className="mt-1 block text-caption text-muted">{row.skipReason}</span>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="housekeeping.task.manage">
            {["PENDING", "ASSIGNED"].includes(row.status) && (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => move(row, "IN_PROGRESS")}>
                Start
              </Button>
            )}
            {row.status === "IN_PROGRESS" && (
              <Button size="sm" variant="okOutline" onClick={() => setCompleting(row)}>
                Complete
              </Button>
            )}
          </Can>
          <Can do="housekeeping.task.verify">
            {row.status === "COMPLETED" && (
              <Button size="sm" variant="ghost" disabled={pending} onClick={() => move(row, "VERIFIED")}>
                Verify
              </Button>
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={5}>
        <MiniStat label="Today" value={summary.total} tone="slate" icon="glyph-ListChecks" />
        <MiniStat label="Pending" value={summary.pending} tone={summary.pending ? "warn" : "ok"} icon="glyph-Hourglass" />
        <MiniStat label="In progress" value={summary.inProgress} tone="info" icon="glyph-BrushCleaning" />
        <MiniStat label="Completed" value={summary.completed} tone="ok" icon="glyph-CircleCheck" />
        <MiniStat label="Verified" value={summary.verified} tone="ok" icon="glyph-ClipboardCheck" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Cleaning tasks — today"
          rows={tasks}
          columns={columns}
          searchable
          searchKeys={["roomNumber", "type", "assignedToName"]}
          searchPlaceholder="Room, task or staff…"
          exportable
          pageSize={25}
          empty={
            <EmptyState icon="glyph-BrushCleaning" title="No tasks scheduled for today" hint="Generate the daily round, or add a one-off task.">
              <Can do="housekeeping.task.manage">
                <Button icon="glyph-WandSparkles" onClick={() => setGenerating(true)}>
                  Generate daily round
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="housekeeping.task.manage">
                <Button size="sm" variant="outline" icon="glyph-WandSparkles" onClick={() => setGenerating(true)}>
                  Generate round
                </Button>
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add task
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateTaskModal
        open={creating}
        onClose={() => setCreating(false)}
        staff={staff}
        rooms={rooms}
        hostelId={hostelId}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <GenerateModal
        open={generating}
        onClose={() => setGenerating(false)}
        hostelId={hostelId}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setGenerating(false);
          router.refresh();
        }}
      />

      <CompleteModal task={completing} onClose={() => setCompleting(null)} onConfirm={move} pending={pending} />

      <Toast toast={toast} />
    </>
  );
}

function CreateTaskModal({ open, onClose, staff, rooms, hostelId, onDone }) {
  const [form, setForm] = useState({ roomId: "", bedId: "", type: "DAILY_CLEAN", priority: "MEDIUM", scheduledFor: today(), assignedToId: "", notes: "" });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const room = rooms.find((r) => r.id === form.roomId);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createHousekeepingTaskAction({
        hostelId,
        roomId: form.roomId || undefined,
        bedId: form.bedId || undefined,
        type: form.type,
        priority: form.priority,
        scheduledFor: form.scheduledFor,
        assignedToId: form.assignedToId || undefined,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm({ ...form, roomId: "", bedId: "", notes: "" });
        onDone("Task scheduled.");
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a cleaning task"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !hostelId}>
            {pending ? "Scheduling…" : "Schedule task"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={2}>
        <Field label="Task" required>
          <Select value={form.type} onChange={(v) => set({ type: v })} options={TYPES} />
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
        <Field label="Room">
          <Select
            value={form.roomId}
            onChange={(v) => set({ roomId: v, bedId: "" })}
            options={[{ value: "", label: "Property-wide" }, ...rooms.map((r) => ({ value: r.id, label: `Room ${r.number}` }))]}
          />
        </Field>
        {room && (
          <Field label="Bed" hint="Optional">
            <Select
              value={form.bedId}
              onChange={(v) => set({ bedId: v })}
              options={[{ value: "", label: "Whole room" }, ...room.beds.map((b) => ({ value: b.id, label: `Bed ${b.label}` }))]}
            />
          </Field>
        )}
      </FormRow>
      <FormRow cols={2}>
        <Field label="Due" required>
          <input
            type="date"
            value={form.scheduledFor}
            onChange={(e) => set({ scheduledFor: e.target.value })}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
        <Field label="Assign to">
          <Select
            value={form.assignedToId}
            onChange={(v) => set({ assignedToId: v })}
            options={[{ value: "", label: "Unassigned" }, ...staff.map((s) => ({ value: s.id, label: `${s.fullName} — ${s.designation}` }))]}
          />
        </Field>
      </FormRow>
      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}

function GenerateModal({ open, onClose, hostelId, onDone }) {
  const [scheduledFor, setScheduledFor] = useState(today);
  const [type, setType] = useState("DAILY_CLEAN");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await generateDailyTasksAction({ hostelId, scheduledFor, type });
      if (result.ok) {
        onDone(
          result.data.created > 0
            ? `${result.data.created} task(s) generated, ${result.data.skipped} already covered.`
            : "Every room already has a task for that day."
        );
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Generate the daily round"
      subtitle="One task per active room"
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !hostelId}>
            {pending ? "Generating…" : "Generate"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-ShieldCheck mt-0.5 text-brand" />
        Running this twice is safe — a room that already has a task of this type for the day is skipped rather than
        given a duplicate.
      </p>
      <FormRow cols={2}>
        <Field label="For" required>
          <input
            type="date"
            value={scheduledFor}
            onChange={(e) => setScheduledFor(e.target.value)}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
        <Field label="Type">
          <Select
            value={type}
            onChange={setType}
            options={[
              { value: "DAILY_CLEAN", label: "Daily clean" },
              { value: "DEEP_CLEAN", label: "Deep clean" },
              { value: "INSPECTION", label: "Inspection" },
            ]}
          />
        </Field>
      </FormRow>
    </Modal>
  );
}

function CompleteModal({ task, onClose, onConfirm, pending }) {
  const [bedStatusAfter, setBedStatusAfter] = useState("AVAILABLE");
  const [notes, setNotes] = useState("");

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      title="Complete this clean"
      subtitle={task ? `${task.type.toLowerCase().replace(/_/g, " ")}${task.roomNumber ? ` · room ${task.roomNumber}` : ""}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(task, "COMPLETED", { bedStatusAfter: task.bedLabel ? bedStatusAfter : undefined, notes: notes || undefined })}
            disabled={pending}
          >
            {pending ? "Saving…" : "Mark complete"}
          </Button>
        </>
      }
    >
      {task?.bedLabel ? (
        <>
          <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
            <Glyph className="glyph-BedDouble mt-0.5 text-brand" />
            This task covers bed {task.bedLabel}. What state should it be left in? This is what puts it back on the bed
            map as ready to let.
          </p>
          <Field label="Leave the bed as" required>
            <Select value={bedStatusAfter} onChange={setBedStatusAfter} options={BED_AFTER} />
          </Field>
        </>
      ) : (
        <p className="mb-3 text-xs leading-relaxed text-muted">
          This is a room-level task, so no individual bed state changes.
        </p>
      )}
      <Field label="Notes">
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
