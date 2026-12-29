"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Chip,
  ConfirmDialog,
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
import { changeSubscriptionAction, createMealPlanAction, subscribeResidentAction } from "@/server/actions/mess";

/* Plans and who is on them. Cancelling a subscription does not delete it — it
   ends, so the months already billed against it stay explicable. */

const SITTINGS = [
  ["includesBreakfast", "optOutBreakfast", "Breakfast"],
  ["includesLunch", "optOutLunch", "Lunch"],
  ["includesSnacks", "optOutSnacks", "Snacks"],
  ["includesDinner", "optOutDinner", "Dinner"],
];

const STATUS_TONE = { ACTIVE: "ok", PAUSED: "warn", CANCELLED: "slate" };

export default function MealPlansPanel({ plans, subscriptions, residents }) {
  const router = useRouter();
  const [creatingPlan, setCreatingPlan] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [cancelling, setCancelling] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const active = subscriptions.filter((s) => s.status === "ACTIVE");

  function toggleOptOut(subscription, field, value) {
    startTransition(async () => {
      const result = await changeSubscriptionAction({ subscriptionId: subscription.id, [field]: value });
      if (result.ok) {
        pushToast({ tone: "ok", message: "Subscription updated." });
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  function cancel() {
    const subscription = cancelling;
    setCancelling(null);
    startTransition(async () => {
      const result = await changeSubscriptionAction({ subscriptionId: subscription.id, status: "CANCELLED" });
      if (result.ok) {
        pushToast({ tone: "ok", message: "Subscription ended." });
        router.refresh();
      } else {
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  const columns = [
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div>
          <span className="block truncate font-semibold text-ink">{row.residentName}</span>
          <span className="block truncate text-xs text-muted">
            {row.residentCode}
            {row.roomNumber && ` · room ${row.roomNumber}`}
          </span>
        </div>
      ),
    },
    { key: "planName", label: "Plan", render: (row) => <Badge tone="brand">{row.planName}</Badge> },
    {
      key: "monthlyCharge",
      label: "Charge",
      sortValue: (row) => Number(row.monthlyCharge),
      render: (row) => <span className="tnum text-xs">{exactMoney(row.monthlyCharge)}</span>,
    },
    {
      key: "optOuts",
      label: "Skipping",
      render: (row) => {
        const skipped = SITTINGS.filter(([, optOut]) => row[optOut]).map(([, , label]) => label);
        return skipped.length ? (
          <span className="flex flex-wrap gap-1">
            {skipped.map((s) => (
              <Chip key={s}>{s}</Chip>
            ))}
          </span>
        ) : (
          <span className="text-xs text-muted">Nothing</span>
        );
      },
    },
    {
      key: "startDate",
      label: "Since",
      sortValue: (row) => new Date(row.startDate).getTime(),
      render: (row) => <span className="text-xs">{fmtDate(toIso(row.startDate))}</span>,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase()}</Badge>,
    },
    {
      key: "actions",
      label: "",
      render: (row) =>
        row.status === "ACTIVE" ? (
          <div className="flex justify-end">
            <Can do="mess.subscription.manage">
              <Button size="sm" variant="ghost" onClick={() => setCancelling(row)}>
                End
              </Button>
            </Can>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Active plans" value={plans.filter((p) => p.isActive).length} tone="brand" icon="glyph-ListChecks" />
        <MiniStat label="Subscribers" value={active.length} tone="ok" icon="glyph-Users" />
        <MiniStat
          label="Monthly mess revenue"
          value={money(plans.reduce((t, p) => t + Number(p.monthlyRevenue), 0).toFixed(2), { compact: true })}
          tone="ok"
          icon="glyph-Banknote"
        />
      </KpiRow>

      <Card className="mt-4">
        <SectionHeader onAdd={() => setCreatingPlan(true)} />
        {plans.length === 0 ? (
          <EmptyState icon="glyph-ListChecks" title="No meal plans" hint="Create a plan before subscribing anyone." />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[0.875rem] font-bold text-ink">{plan.name}</p>
                    <p className="text-xs text-muted">{plan.code}</p>
                  </div>
                  {!plan.isActive && <Badge tone="slate">Inactive</Badge>}
                </div>

                <p className="tnum mt-3 text-xl font-bold text-ink">{money(plan.monthlyCharge)}</p>
                <p className="text-xs text-muted">per month</p>

                <div className="mt-3 flex flex-wrap gap-1 border-t border-line pt-3">
                  {SITTINGS.filter(([includes]) => plan[includes]).map(([, , label]) => (
                    <Chip key={label}>{label}</Chip>
                  ))}
                </div>

                <p className="mt-3 text-xs text-muted">
                  <span className="tnum font-bold text-ink">{plan.subscriberCount}</span> subscriber
                  {plan.subscriberCount === 1 ? "" : "s"} · {money(plan.monthlyRevenue)}/mo
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Subscriptions"
          rows={subscriptions}
          columns={columns}
          searchable
          searchKeys={["residentName", "residentCode", "planName", "roomNumber"]}
          searchPlaceholder="Resident, code, plan or room…"
          exportable
          pageSize={20}
          empty={
            <EmptyState
              icon="glyph-Utensils"
              title="Nobody is on a meal plan"
              hint="Subscribe residents so the kitchen knows how many to cook for."
            >
              <Can do="mess.subscription.manage">
                <Button icon="glyph-Plus" onClick={() => setSubscribing(true)}>
                  Subscribe a resident
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="mess.subscription.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setSubscribing(true)}>
                  Subscribe
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreatePlanModal
        open={creatingPlan}
        onClose={() => setCreatingPlan(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreatingPlan(false);
          router.refresh();
        }}
      />

      <SubscribeModal
        open={subscribing}
        onClose={() => setSubscribing(false)}
        plans={plans.filter((p) => p.isActive)}
        residents={residents}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setSubscribing(false);
          router.refresh();
        }}
      />

      <ConfirmDialog pending={pending}
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        onConfirm={cancel}
        title="End this subscription?"
        message={
          cancelling
            ? `${cancelling.residentName} will stop being counted for meals from today. The subscription is not deleted — it ends, so months already billed against it stay explicable.`
            : ""
        }
        confirmLabel="Yes, end it"
      />

      <Toast toast={toast} />
    </>
  );
}

function SectionHeader({ onAdd }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-section font-semibold text-ink">Meal plans</h3>
        <p className="mt-0.5 text-xs text-muted">What each plan covers and what it costs</p>
      </div>
      <Can do="mess.plan.manage">
        <Button size="sm" icon="glyph-Plus" onClick={onAdd}>
          Add plan
        </Button>
      </Can>
    </div>
  );
}

function CreatePlanModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({
    name: "",
    code: "",
    monthlyCharge: "",
    perMealCharge: "",
    description: "",
    includesBreakfast: true,
    includesLunch: true,
    includesSnacks: false,
    includesDinner: true,
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createMealPlanAction({
        ...form,
        perMealCharge: form.perMealCharge || undefined,
        description: form.description || undefined,
      });
      if (result.ok) {
        setForm({ ...form, name: "", code: "", monthlyCharge: "", perMealCharge: "", description: "" });
        onDone(`Meal plan ${result.data.name} created.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a meal plan"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.name.trim().length < 2 || !(Number(form.monthlyCharge) > 0)}>
            {pending ? "Creating…" : "Create plan"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={2}>
        <Field label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Veg Only" />
        </Field>
        <Field label="Code" required>
          <Input value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. VEG" />
        </Field>
      </FormRow>
      <FormRow cols={2}>
        <Field label="Monthly charge" required hint="NPR">
          <Input value={form.monthlyCharge} onChange={(e) => set({ monthlyCharge: e.target.value })} placeholder="6500.00" />
        </Field>
        <Field label="Per-meal charge" hint="For non-subscribers taking a single meal">
          <Input value={form.perMealCharge} onChange={(e) => set({ perMealCharge: e.target.value })} placeholder="180.00" />
        </Field>
      </FormRow>
      <p className="mb-2 text-xs font-semibold text-ink-2">Sittings included</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SITTINGS.map(([includes, , label]) => (
          <label key={includes} className="flex items-center gap-2 text-xs font-medium text-ink-2">
            <input type="checkbox" checked={form[includes]} onChange={(e) => set({ [includes]: e.target.checked })} />
            {label}
          </label>
        ))}
      </div>
      <Field label="Description" className="mt-3">
        <Textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
    </Modal>
  );
}

function SubscribeModal({ open, onClose, plans, residents, onDone }) {
  const [form, setForm] = useState({
    residentId: "",
    mealPlanId: "",
    startDate: new Date().toISOString().slice(0, 10),
    optOutBreakfast: false,
    optOutLunch: false,
    optOutSnacks: false,
    optOutDinner: false,
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const plan = plans.find((p) => p.id === form.mealPlanId);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await subscribeResidentAction(form);
      if (result.ok) {
        setForm({ ...form, residentId: "", mealPlanId: "" });
        onDone("Resident subscribed.");
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Subscribe a resident"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.residentId || !form.mealPlanId}>
            {pending ? "Subscribing…" : "Subscribe"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Resident" required>
        <Select
          value={form.residentId}
          onChange={(v) => set({ residentId: v })}
          options={[
            { value: "", label: "Choose a resident…" },
            ...residents.map((r) => ({ value: r.id, label: `${r.fullName} (${r.code})` })),
          ]}
        />
      </Field>
      <FormRow cols={2}>
        <Field label="Plan" required>
          <Select
            value={form.mealPlanId}
            onChange={(v) => set({ mealPlanId: v })}
            options={[
              { value: "", label: "Choose a plan…" },
              ...plans.map((p) => ({ value: p.id, label: `${p.name} — ${money(p.monthlyCharge)}/mo` })),
            ]}
          />
        </Field>
        <Field label="Starting" required>
          <input
            type="date"
            value={form.startDate}
            onChange={(e) => set({ startDate: e.target.value })}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
      </FormRow>

      {plan && (
        <>
          <p className="mb-2 mt-3 text-xs font-semibold text-ink-2">Skip any sittings?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SITTINGS.filter(([includes]) => plan[includes]).map(([, optOut, label]) => (
              <label key={optOut} className="flex items-center gap-2 text-xs font-medium text-ink-2">
                <input type="checkbox" checked={form[optOut]} onChange={(e) => set({ [optOut]: e.target.checked })} />
                Skip {label.toLowerCase()}
              </label>
            ))}
          </div>
          <p className="mt-2 text-caption leading-relaxed text-muted">
            Skipping a sitting removes them from that meal&apos;s count. The monthly charge is unchanged.
          </p>
        </>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
