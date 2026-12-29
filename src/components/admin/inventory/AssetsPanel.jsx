"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Field,
  FormRow,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  RadioGroup,
  SectionTitle,
  Select,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate } from "@/lib/format";
import {
  allocateAssetAction,
  createAssetCategoryAction,
  createAssetsAction,
  releaseAssetAction,
  reportDamageAction,
  resolveDamageAction,
} from "@/server/actions/operations";

/* Individually tracked furniture and equipment. The important behaviour here is
   what does NOT happen: damaging or writing off an asset never removes it. */

const STATUS_TONE = {
  IN_STORE: "info",
  ALLOCATED: "ok",
  DAMAGED: "bad",
  UNDER_MAINTENANCE: "warn",
  WRITTEN_OFF: "slate",
};

const SEVERITY = [
  { value: "MINOR", label: "Minor", hint: "Cosmetic or easily fixed." },
  { value: "MODERATE", label: "Moderate", hint: "Usable, but needs work." },
  { value: "SEVERE", label: "Severe", hint: "Out of use until repaired." },
  { value: "TOTAL_LOSS", label: "Total loss", hint: "Beyond economical repair." },
];

export default function AssetsPanel({ assets, damage, summary, categories, rooms, residents }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [allocating, setAllocating] = useState(null);
  const [releasing, setReleasing] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [resolving, setResolving] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const openDamage = damage.filter((d) => d.resolution === "PENDING");

  function release() {
    const asset = releasing;
    setReleasing(null);
    startTransition(async () => {
      const result = await releaseAssetAction({ assetId: asset.id, reason: "Returned to store" });
      if (result.ok) {
        pushToast({ tone: "ok", message: `${asset.name} returned to store.` });
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "code",
      label: "Asset",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.name}</span>
          <span className="block text-xs text-muted">
            {row.code} · {row.categoryName}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div>
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>
          {row.writtenOffReason && (
            <span className="mt-1 block max-w-[180px] truncate text-caption text-muted" title={row.writtenOffReason}>
              {row.writtenOffReason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "location",
      label: "Location",
      render: (row) => <span className="text-xs">{row.location ?? <span className="text-faint">In store</span>}</span>,
    },
    { key: "condition", label: "Condition", render: (row) => <span className="text-xs text-muted">{row.condition.toLowerCase()}</span> },
    {
      key: "unitCost",
      label: "Cost",
      sortValue: (row) => Number(row.unitCost ?? 0),
      render: (row) => <span className="tnum text-xs text-muted">{row.unitCost ? exactMoney(row.unitCost) : "—"}</span>,
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="inventory.asset.manage">
            {row.status === "IN_STORE" && (
              <Button size="sm" variant="outline" icon="glyph-MapPin" onClick={() => setAllocating(row)}>
                Allocate
              </Button>
            )}
            {row.status === "ALLOCATED" && (
              <Button size="sm" variant="ghost" onClick={() => setReleasing(row)}>
                Return
              </Button>
            )}
          </Can>
          <Can do="inventory.damage.report">
            {["IN_STORE", "ALLOCATED"].includes(row.status) && (
              <Button size="sm" variant="dangerOutline" icon="glyph-Hammer" onClick={() => setReporting(row)}>
                Damage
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
        <MiniStat label="Total" value={summary.assets.total} tone="slate" icon="glyph-Armchair" />
        <MiniStat label="Allocated" value={summary.assets.allocated} tone="ok" icon="glyph-MapPin" />
        <MiniStat label="In store" value={summary.assets.inStore} tone="info" icon="glyph-Warehouse" />
        <MiniStat label="Damaged" value={summary.assets.damaged} tone={summary.assets.damaged ? "bad" : "ok"} icon="glyph-Hammer" />
        <MiniStat
          label="Under repair"
          value={summary.assets.underMaintenance}
          tone={summary.assets.underMaintenance ? "warn" : "slate"}
          icon="glyph-Wrench"
        />
      </KpiRow>

      {openDamage.length > 0 && (
        <Card className="mt-4">
          <SectionTitle title="Damage awaiting a decision" subtitle="Repair, replace or write off — the asset is kept either way" />
          <ul className="divide-y divide-line rounded-xl border border-line">
            {openDamage.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold text-ink">
                    {d.assetName} <span className="font-normal text-muted">{d.code}</span>
                    <Badge tone={d.severity === "TOTAL_LOSS" || d.severity === "SEVERE" ? "bad" : "warn"} className="ml-2">
                      {d.severity.toLowerCase().replace(/_/g, " ")}
                    </Badge>
                  </span>
                  <span className="block text-xs text-muted">{d.description}</span>
                  <span className="block text-caption text-faint">
                    Reported {fmtDate(toIso(d.reportedAt))}
                    {d.residentName && ` · ${d.residentName} responsible`}
                    {d.estimatedCost && ` · est. ${exactMoney(d.estimatedCost)}`}
                  </span>
                </span>
                <Can do="inventory.damage.resolve">
                  <Button size="sm" variant="outline" onClick={() => setResolving(d)}>
                    Decide
                  </Button>
                </Can>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title="Furniture & assets"
          rows={assets}
          columns={columns}
          searchable
          searchKeys={["name", "code", "categoryName", "serialNumber", "location"]}
          searchPlaceholder="Name, code, category or room…"
          exportable
          showPageSize
          pageSize={20}
          empty={
            <EmptyState icon="glyph-Armchair" title="No assets tracked yet" hint="Add furniture and equipment so it can be allocated to rooms.">
              <Can do="inventory.asset.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add assets
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="inventory.asset.manage">
                <Button size="sm" variant="outline" icon="glyph-FolderPlus" onClick={() => setAddingCategory(true)}>
                  Category
                </Button>
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add assets
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateAssetsModal
        open={creating}
        onClose={() => setCreating(false)}
        categories={categories}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <CategoryModal
        open={addingCategory}
        onClose={() => setAddingCategory(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setAddingCategory(false);
          router.refresh();
        }}
      />

      <AllocateModal
        asset={allocating}
        rooms={rooms}
        onClose={() => setAllocating(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setAllocating(null);
          router.refresh();
        }}
      />

      <DamageModal
        asset={reporting}
        residents={residents}
        onClose={() => setReporting(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setReporting(null);
          router.refresh();
        }}
      />

      <ResolveDamageModal
        report={resolving}
        onClose={() => setResolving(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setResolving(null);
          router.refresh();
        }}
      />

      <ConfirmDialog pending={pending}
        open={Boolean(releasing)}
        onClose={() => setReleasing(null)}
        onConfirm={release}
        title="Return this asset to store?"
        message={releasing ? `${releasing.name} will be unallocated from ${releasing.location}.` : ""}
        confirmLabel="Yes, return it"
        tone="primary"
      />

      <Toast toast={toast} />
    </>
  );
}

function CreateAssetsModal({ open, onClose, categories, onDone }) {
  const [form, setForm] = useState({
    assetCategoryId: "",
    name: "",
    quantity: "1",
    unitCost: "",
    condition: "NEW",
    serialNumber: "",
    notes: "",
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createAssetsAction({
        ...form,
        unitCost: form.unitCost || undefined,
        serialNumber: form.serialNumber || undefined,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm({ ...form, name: "", quantity: "1", unitCost: "", serialNumber: "" });
        onDone(`${result.data.count} asset(s) added.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add assets"
      subtitle="Each unit gets its own record, so they can be tracked and damaged individually"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !form.assetCategoryId || form.name.trim().length < 2}>
            {pending ? "Adding…" : "Add assets"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={2}>
        <Field label="Category" required>
          <Select
            value={form.assetCategoryId}
            onChange={(v) => set({ assetCategoryId: v })}
            options={[{ value: "", label: "Choose…" }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
          />
        </Field>
        <Field label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Steel study chair" />
        </Field>
      </FormRow>
      <FormRow cols={3}>
        <Field label="How many" required>
          <Input value={form.quantity} onChange={(e) => set({ quantity: e.target.value })} type="number" min="1" max="200" />
        </Field>
        <Field label="Unit cost">
          <Input value={form.unitCost} onChange={(e) => set({ unitCost: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="Condition">
          <Select
            value={form.condition}
            onChange={(v) => set({ condition: v })}
            options={["NEW", "GOOD", "FAIR", "POOR"].map((c) => ({ value: c, label: c.toLowerCase() }))}
          />
        </Field>
      </FormRow>
      {form.quantity === "1" && (
        <Field label="Serial number">
          <Input value={form.serialNumber} onChange={(e) => set({ serialNumber: e.target.value })} />
        </Field>
      )}
      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}

function CategoryModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({ name: "", code: "", usefulLifeMonths: "", description: "" });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createAssetCategoryAction({
        name: form.name,
        code: form.code,
        usefulLifeMonths: form.usefulLifeMonths || undefined,
        description: form.description || undefined,
      });
      if (result.ok) {
        setForm({ name: "", code: "", usefulLifeMonths: "", description: "" });
        onDone(`Category ${result.data.name} added.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add an asset category"
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.name.trim().length < 2 || form.code.trim().length < 2}>
            {pending ? "Adding…" : "Add category"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={2}>
        <Field label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Code" required>
          <Input value={form.code} onChange={(e) => set({ code: e.target.value })} />
        </Field>
      </FormRow>
      <Field label="Useful life (months)" hint="Used to flag assets due for replacement">
        <Input value={form.usefulLifeMonths} onChange={(e) => set({ usefulLifeMonths: e.target.value })} type="number" />
      </Field>
      <Field label="Description">
        <Textarea rows={2} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
    </Modal>
  );
}

function AllocateModal({ asset, rooms, onClose, onDone }) {
  const [roomId, setRoomId] = useState("");
  const [bedId, setBedId] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const room = rooms.find((r) => r.id === roomId);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await allocateAssetAction({
        assetId: asset.id,
        roomId: roomId || undefined,
        bedId: bedId || undefined,
      });
      if (result.ok) {
        setRoomId("");
        setBedId("");
        onDone(`${asset.name} allocated.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Allocate this asset"
      subtitle={asset ? `${asset.name} · ${asset.code}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !roomId}>
            {pending ? "Allocating…" : "Allocate"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Room" required>
        <Select
          value={roomId}
          onChange={(v) => {
            setRoomId(v);
            setBedId("");
          }}
          options={[{ value: "", label: "Choose a room…" }, ...rooms.map((r) => ({ value: r.id, label: `Room ${r.number}` }))]}
        />
      </Field>
      {room && room.beds.length > 0 && (
        <Field label="Bed" hint="Optional — leave blank for a shared item">
          <Select
            value={bedId}
            onChange={setBedId}
            options={[
              { value: "", label: "Shared in the room" },
              ...room.beds.map((b) => ({ value: b.id, label: `Bed ${b.label}` })),
            ]}
          />
        </Field>
      )}
    </Modal>
  );
}

function DamageModal({ asset, residents, onClose, onDone }) {
  const [form, setForm] = useState({ severity: "MINOR", description: "", estimatedCost: "", residentId: "" });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await reportDamageAction({
        assetId: asset.id,
        severity: form.severity,
        description: form.description,
        estimatedCost: form.estimatedCost || undefined,
        residentId: form.residentId || undefined,
        imageFileIds: [],
      });
      if (result.ok) {
        setForm({ severity: "MINOR", description: "", estimatedCost: "", residentId: "" });
        onDone(`Damage ${result.data.code} reported.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(asset)}
      onClose={onClose}
      title="Report damage"
      subtitle={asset ? `${asset.name} · ${asset.code}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={submit} disabled={pending || form.description.trim().length < 5}>
            {pending ? "Reporting…" : "Report damage"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-ShieldCheck mt-0.5 text-brand" />
        The asset is not deleted. It moves to damaged and keeps its purchase details and history, so what was owned and
        what happened to it both stay on the record.
      </p>
      <Field label="Severity" required>
        <RadioGroup stacked value={form.severity} onChange={(v) => set({ severity: v })} options={SEVERITY} />
      </Field>
      <Field label="What happened?" required>
        <Textarea rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
      <FormRow cols={2}>
        <Field label="Estimated cost">
          <Input value={form.estimatedCost} onChange={(e) => set({ estimatedCost: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="Resident responsible" hint="Optional — drives a damage charge">
          <Select
            value={form.residentId}
            onChange={(v) => set({ residentId: v })}
            options={[{ value: "", label: "Nobody / wear and tear" }, ...residents.map((r) => ({ value: r.id, label: r.fullName }))]}
          />
        </Field>
      </FormRow>
    </Modal>
  );
}

function ResolveDamageModal({ report, onClose, onDone }) {
  const [form, setForm] = useState({ resolution: "REPAIR", resolutionNotes: "", cost: "", chargedAmount: "", scheduledFor: "", technician: "" });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await resolveDamageAction({
        damageReportId: report.id,
        resolution: form.resolution,
        resolutionNotes: form.resolutionNotes,
        cost: form.cost || undefined,
        chargedAmount: form.chargedAmount || undefined,
        scheduledFor: form.scheduledFor || undefined,
        technician: form.technician || undefined,
      });
      if (result.ok) {
        setForm({ resolution: "REPAIR", resolutionNotes: "", cost: "", chargedAmount: "", scheduledFor: "", technician: "" });
        onDone("Decision recorded.");
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(report)}
      onClose={onClose}
      title="Repair, replace or write off?"
      subtitle={report ? `${report.assetName} · ${report.code}` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.resolutionNotes.trim().length < 3}>
            {pending ? "Saving…" : "Record decision"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Decision" required>
        <RadioGroup
          stacked
          value={form.resolution}
          onChange={(v) => set({ resolution: v })}
          options={[
            { value: "REPAIR", label: "Repair", hint: "Schedules a repair and takes the asset out of use." },
            { value: "REPLACE", label: "Replace", hint: "Retires this one; buy a new unit separately." },
            { value: "WRITE_OFF", label: "Write off", hint: "Retired with no replacement. The record is kept." },
          ]}
        />
      </Field>
      <Field label="Notes" required>
        <Textarea rows={2} value={form.resolutionNotes} onChange={(e) => set({ resolutionNotes: e.target.value })} />
      </Field>
      {form.resolution === "REPAIR" && (
        <FormRow cols={2}>
          <Field label="Scheduled for" required>
            <input
              type="date"
              value={form.scheduledFor}
              onChange={(e) => set({ scheduledFor: e.target.value })}
              className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
            />
          </Field>
          <Field label="Repair cost">
            <Input value={form.cost} onChange={(e) => set({ cost: e.target.value })} inputMode="decimal" />
          </Field>
        </FormRow>
      )}
      {report?.residentName && (
        <Field label={`Charge to ${report.residentName}`} hint="Recorded on the report for billing to pick up">
          <Input value={form.chargedAmount} onChange={(e) => set({ chargedAmount: e.target.value })} inputMode="decimal" />
        </Field>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
