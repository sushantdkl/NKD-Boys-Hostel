"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  Field,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  SectionTitle,
  Textarea,
  Toast,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { fmtDate, money } from "@/lib/format";
import { recordServedAction, upsertMenuAction } from "@/server/actions/mess";

/* A week of sittings. Each cell shows what was planned, what was expected, and
   what was actually served — the last of which only the kitchen can fill in. */

const MEALS = [
  { type: "BREAKFAST", label: "Breakfast", icon: "glyph-Coffee" },
  { type: "LUNCH", label: "Lunch", icon: "glyph-Soup" },
  { type: "SNACKS", label: "Snacks", icon: "glyph-Cookie" },
  { type: "DINNER", label: "Dinner", icon: "glyph-Utensils" },
];

export default function MenuPlanner({ week, summary }) {
  const router = useRouter();
  const [editing, setEditing] = useState(null);
  const [serving, setServing] = useState(null);
  const [toast, pushToast] = useToast();

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Subscribers" value={summary.subscribers} tone="ok" icon="glyph-Users" />
        <MiniStat label="Meals today" value={summary.mealsToday} tone="brand" icon="glyph-Utensils" />
        <MiniStat label="Away today" value={summary.awayToday} tone={summary.awayToday ? "warn" : "slate"} icon="glyph-Briefcase" />
        <MiniStat
          label="Mess revenue"
          value={money(summary.monthlyRevenue, { compact: true })}
          tone="ok"
          icon="glyph-Banknote"
        />
      </KpiRow>

      <Card className="mt-4">
        <SectionTitle
          title="Menu planner"
          subtitle={`${fmtDate(toIso(week.start))} – ${fmtDate(toIso(week.end))}`}
        />

        <div className="thin-scroll -mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Day</th>
                {MEALS.map((meal) => (
                  <th key={meal.type}>
                    <Glyph className={`${meal.icon} mr-1.5 text-caption text-faint`} />
                    {meal.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {week.days.map((day) => (
                <tr key={String(day.date)}>
                  <td className="whitespace-nowrap">
                    <span className="block text-body font-semibold text-ink">
                      {fmtDate(toIso(day.date), { weekday: true, withYear: false })}
                    </span>
                  </td>
                  {day.meals.map((meal) => (
                    <td key={meal.mealType} className="align-top">
                      <button
                        type="button"
                        onClick={() => setEditing({ date: toIso(day.date), meal })}
                        className="w-full rounded-lg border border-line bg-surface-2 p-2 text-left transition hover:border-line-strong"
                      >
                        {meal.items.length > 0 ? (
                          <>
                            <span className="flex flex-wrap gap-1">
                              {meal.items.slice(0, 3).map((item) => (
                                <Chip key={item}>{item}</Chip>
                              ))}
                              {meal.items.length > 3 && <Chip>+{meal.items.length - 3}</Chip>}
                            </span>
                            <span className="mt-1.5 block text-caption text-muted">
                              {meal.expectedCount != null && `${meal.expectedCount} expected`}
                              {meal.servedCount != null && ` · ${meal.servedCount} served`}
                            </span>
                          </>
                        ) : (
                          <span className="text-caption text-faint">Not planned</span>
                        )}
                      </button>
                      {meal.id && meal.servedCount == null && (
                        <Can do="mess.menu.manage">
                          <button
                            type="button"
                            onClick={() => setServing({ ...meal, date: toIso(day.date) })}
                            className="mt-1 text-caption font-medium text-brand hover:underline"
                          >
                            Record served
                          </button>
                        </Can>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <Glyph className="glyph-Info mt-0.5 text-brand" />
          The expected head count is snapshotted when a sitting is planned, so the kitchen can still see what it was
          catering for even if somebody&apos;s leave changes afterwards.
        </p>
      </Card>

      <EditMenuModal
        target={editing}
        onClose={() => setEditing(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setEditing(null);
          router.refresh();
        }}
      />

      <RecordServedModal
        target={serving}
        onClose={() => setServing(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setServing(null);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

function EditMenuModal({ target, onClose, onDone }) {
  const [items, setItems] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [loadedFor, setLoadedFor] = useState(null);

  /* Seed the form from whatever is already planned, once per sitting. */
  const key = target ? `${target.date}-${target.meal.mealType}` : null;
  if (target && loadedFor !== key) {
    setLoadedFor(key);
    setItems(target.meal.items.join(", "));
    setDescription(target.meal.description ?? "");
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await upsertMenuAction({
        date: target.date,
        mealType: target.meal.mealType,
        items: items
          .split(",")
          .map((i) => i.trim())
          .filter(Boolean),
        description: description || undefined,
      });
      if (result.ok) onDone("Menu saved.");
      else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={target ? `${target.meal.mealType.charAt(0)}${target.meal.mealType.slice(1).toLowerCase()}` : "Menu"}
      subtitle={target ? fmtDate(target.date) : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Can do="mess.menu.manage">
            <Button onClick={submit} disabled={pending}>
              {pending ? "Saving…" : "Save menu"}
            </Button>
          </Can>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Dishes" hint="Comma separated">
        <Input value={items} onChange={(e) => setItems(e.target.value)} placeholder="Dal, Bhat, Tarkari, Achar" />
      </Field>
      <Field label="Note" hint="Anything the kitchen should know">
        <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      {target?.meal.expectedCount != null && (
        <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">
          <Glyph className="glyph-Users mr-1.5 text-faint" />
          {target.meal.expectedCount} expected at this sitting when it was planned.
        </p>
      )}
    </Modal>
  );
}

function RecordServedModal({ target, onClose, onDone }) {
  const [count, setCount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await recordServedAction({
        menuPlanId: target.id,
        servedCount: count,
        notes: notes || undefined,
      });
      if (result.ok) {
        setCount("");
        setNotes("");
        onDone("Served count recorded.");
      } else setError(result.error);
    });
  }

  const variance = target?.expectedCount != null && count !== "" ? Number(count) - target.expectedCount : null;

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title="Record what was served"
      subtitle={target ? `${target.mealType.toLowerCase()} · ${fmtDate(target.date)}` : undefined}
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || count === ""}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Plates served" required>
        <Input value={count} onChange={(e) => setCount(e.target.value)} type="number" min="0" inputMode="numeric" />
      </Field>
      {target?.expectedCount != null && (
        <p className="mt-2 text-xs text-muted">
          {target.expectedCount} were expected.
          {variance != null && variance !== 0 && (
            <Badge tone={variance > 0 ? "warn" : "info"} className="ml-2">
              {variance > 0 ? `+${variance}` : variance}
            </Badge>
          )}
        </p>
      )}
      <Field label="Notes" className="mt-3">
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
