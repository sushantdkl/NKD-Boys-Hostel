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
import { fmtDate, fmtTime } from "@/lib/format";
import { createShiftAction } from "@/server/actions/admin";

/* Shift schedules. A shift is dated rather than edited in place: putting
   somebody on a new rota adds a row from a date, so last month's roster still
   reads the way it actually ran. */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const iso = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);

function Weekdays({ days = [] }) {
  return (
    <div className="flex gap-0.5">
      {DAYS.map((name, index) => (
        <span
          key={name}
          title={name}
          className={
            days.includes(index)
              ? "grid h-5 w-5 place-items-center rounded bg-brand text-caption font-bold text-brand-ink"
              : "grid h-5 w-5 place-items-center rounded bg-surface-2 text-caption font-semibold text-faint"
          }
        >
          {name[0]}
        </span>
      ))}
    </div>
  );
}

export default function SchedulesPanel({ shifts, staff }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [toast, pushToast] = useToast();

  const today = new Date().toISOString().slice(0, 10);
  const current = shifts.filter((s) => iso(s.effectiveFrom) <= today && (!s.effectiveTo || iso(s.effectiveTo) >= today));
  const covered = new Set(current.map((s) => s.staffId));
  const uncovered = staff.filter((s) => s.status === "ACTIVE" && !covered.has(s.id));

  const columns = [
    {
      key: "staffName",
      label: "Staff",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.staffName}</span>
          <span className="block text-xs text-muted">
            {row.staffCode} · {row.designation}
          </span>
        </div>
      ),
    },
    {
      key: "name",
      label: "Shift",
      render: (row) => (
        <div>
          <span className="text-xs font-semibold text-ink">{row.name}</span>
          <span className="tnum block text-caption text-muted">
            {fmtTime(row.startsAt)} – {fmtTime(row.endsAt)}
          </span>
        </div>
      ),
    },
    {
      key: "weekdays",
      label: "Days",
      sortValue: (row) => row.weekdays.length,
      render: (row) => <Weekdays days={row.weekdays} />,
    },
    {
      key: "effectiveFrom",
      label: "In force",
      sortValue: (row) => new Date(row.effectiveFrom).getTime(),
      render: (row) => (
        <span className="text-xs">
          {fmtDate(iso(row.effectiveFrom))}
          <span className="block text-caption text-faint">
            {row.effectiveTo ? `until ${fmtDate(iso(row.effectiveTo))}` : "open-ended"}
          </span>
        </span>
      ),
    },
    {
      key: "status",
      label: "",
      render: (row) => {
        const active = iso(row.effectiveFrom) <= today && (!row.effectiveTo || iso(row.effectiveTo) >= today);
        const future = iso(row.effectiveFrom) > today;
        return (
          <Badge tone={active ? "ok" : future ? "info" : "slate"}>
            {active ? "running" : future ? "upcoming" : "past"}
          </Badge>
        );
      },
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Shifts running today" value={current.length} tone="ok" icon="glyph-Clock" />
        <MiniStat
          label="Active staff without a shift"
          value={uncovered.length}
          tone={uncovered.length ? "warn" : "ok"}
          icon="glyph-UserRoundClock"
        />
        <MiniStat label="Shift records" value={shifts.length} tone="slate" icon="glyph-CalendarDays" />
      </KpiRow>

      {uncovered.length > 0 && (
        <Card className="mt-4">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
            <Glyph className="glyph-TriangleAlert text-warn" />
            <span className="text-ink">No shift set for:</span>
            {uncovered.map((s) => (
              <Badge key={s.id} tone="warn">
                {s.fullName}
              </Badge>
            ))}
          </p>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="Shift schedules"
          rows={shifts}
          columns={columns}
          searchable
          searchKeys={["staffName", "staffCode", "name", "designation"]}
          searchPlaceholder="Staff or shift name…"
          exportable
          pageSize={20}
          initialSort={{ key: "effectiveFrom", dir: "desc" }}
          empty={
            <EmptyState icon="glyph-CalendarDays" title="No shifts planned" hint="Put your staff on a rota so cover is visible.">
              <Can do="staff.shift.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Plan a shift
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="staff.shift.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Plan shift
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <ShiftModal
        open={creating}
        staff={staff}
        onClose={() => setCreating(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

function ShiftModal({ open, staff, onClose, onDone }) {
  const active = staff.filter((s) => !["RESIGNED", "TERMINATED"].includes(s.status));
  const blank = {
    staffId: active[0]?.id ?? "",
    name: "Morning",
    startsAt: "06:00",
    endsAt: "14:00",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    effectiveFrom: new Date().toISOString().slice(0, 10),
    effectiveTo: "",
    notes: "",
  };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function toggleDay(index) {
    setForm((f) => ({
      ...f,
      weekdays: f.weekdays.includes(index) ? f.weekdays.filter((d) => d !== index) : [...f.weekdays, index].sort(),
    }));
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createShiftAction({
        ...form,
        effectiveTo: form.effectiveTo || undefined,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm(blank);
        onDone(`${result.data.name} shift planned.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Plan a shift"
      subtitle="Dated, so an earlier rota is never rewritten."
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.staffId || form.weekdays.length === 0}>
            {pending ? "Saving…" : "Plan shift"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

      <Field label="Staff" required>
        <Select
          value={form.staffId}
          onChange={(v) => set({ staffId: v })}
          options={active.map((s) => ({ value: s.id, label: `${s.fullName} — ${s.designation}` }))}
        />
      </Field>

      <FormRow cols={3}>
        <Field label="Shift name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Starts" required>
          <input
            type="time"
            value={form.startsAt}
            onChange={(e) => set({ startsAt: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Ends" required>
          <input
            type="time"
            value={form.endsAt}
            onChange={(e) => set({ endsAt: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
      </FormRow>

      <Field label="Days" hint="At least one day.">
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((name, index) => (
            <button
              key={name}
              type="button"
              onClick={() => toggleDay(index)}
              aria-pressed={form.weekdays.includes(index)}
              className={
                form.weekdays.includes(index)
                  ? "rounded-lg border border-transparent bg-brand px-3 py-1.5 text-xs font-semibold text-brand-ink"
                  : "rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-muted hover:bg-surface-2"
              }
            >
              {name}
            </button>
          ))}
        </div>
      </Field>

      <FormRow cols={2}>
        <Field label="Effective from" required>
          <input
            type="date"
            value={form.effectiveFrom}
            onChange={(e) => set({ effectiveFrom: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Effective to" hint="Leave empty for open-ended.">
          <input
            type="date"
            value={form.effectiveTo}
            onChange={(e) => set({ effectiveTo: e.target.value })}
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink"
          />
        </Field>
      </FormRow>

      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}
