"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  EmptyState,
  Field,
  FormRow,
  Input,
  KpiRow,
  MiniStat,
  Modal,
  Progress,
  SectionTitle,
  Select,
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate, money, num } from "@/lib/format";
import { createStockItemAction, recordStockMovementAction, stockLedgerAction } from "@/server/actions/operations";

/* Consumables held by quantity. Every change goes through a movement, and each
   movement records the balance it produced — so the running total can always be
   reconciled against the ledger rather than taken on trust. */

const MOVEMENT_TYPES = [
  { value: "PURCHASE_IN", label: "Received (purchase)" },
  { value: "RETURN", label: "Returned to store" },
  { value: "ISSUE_OUT", label: "Issued out" },
  { value: "WASTAGE", label: "Wastage / spoiled" },
  { value: "ADJUSTMENT", label: "Adjustment (count correction)" },
  { value: "TRANSFER", label: "Transferred out" },
];

const TYPE_TONE = {
  PURCHASE_IN: "ok",
  RETURN: "ok",
  ADJUSTMENT: "info",
  ISSUE_OUT: "warn",
  WASTAGE: "bad",
  TRANSFER: "warn",
};

export default function StockPanel({ stock, summary }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [moving, setMoving] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [toast, pushToast] = useToast();

  async function openLedger(item) {
    setLedger({ loading: true });
    const result = await stockLedgerAction(item.id);
    if (result.ok) setLedger(result.data);
    else {
      setLedger(null);
      pushToast({ tone: "bad", message: result.error.message });
    }
  }

  const columns = [
    {
      key: "name",
      label: "Item",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.name}</span>
          <span className="block text-xs text-muted">
            {row.code} · {row.category}
            {row.isKitchenItem && " · kitchen"}
          </span>
        </div>
      ),
    },
    {
      key: "quantityOnHand",
      label: "On hand",
      sortValue: (row) => Number(row.quantityOnHand),
      render: (row) => (
        <span className={`tnum text-xs font-semibold ${row.belowReorder ? "text-bad" : "text-ink"}`}>
          {num(Number(row.quantityOnHand), 0)} {row.unit}
        </span>
      ),
    },
    {
      key: "reorderLevel",
      label: "Level",
      render: (row) => (
        <div className="min-w-[110px]">
          <Progress
            value={
              Number(row.reorderLevel) > 0
                ? Math.min(100, (Number(row.quantityOnHand) / (Number(row.reorderLevel) * 2)) * 100)
                : 100
            }
            size="sm"
            tone={row.belowReorder ? "bad" : "ok"}
            right={`reorder ${num(Number(row.reorderLevel), 0)}`}
          />
        </div>
      ),
    },
    {
      key: "lastUnitCost",
      label: "Last cost",
      render: (row) => <span className="tnum text-xs text-muted">{row.lastUnitCost ? exactMoney(row.lastUnitCost) : "—"}</span>,
    },
    {
      key: "movementCount",
      label: "Movements",
      render: (row) => <span className="tnum text-xs text-muted">{row.movementCount}</span>,
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end">
          <Can do="inventory.stock.manage">
            <Button size="sm" variant="outline" icon="glyph-ArrowLeftRight" onClick={() => setMoving(row)}>
              Move
            </Button>
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Stock items" value={summary.stockItems} tone="slate" icon="glyph-Boxes" />
        <MiniStat label="Below reorder" value={summary.lowStock} tone={summary.lowStock ? "bad" : "ok"} icon="glyph-TriangleAlert" />
        <MiniStat label="Stock value" value={money(summary.stockValue, { compact: true })} tone="ok" icon="glyph-Wallet" />
        <MiniStat label="Tracked assets" value={summary.assets.total} tone="brand" icon="glyph-Armchair" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Stock"
          rows={stock}
          columns={columns}
          searchable
          searchKeys={["name", "code", "category"]}
          searchPlaceholder="Item, code or category…"
          exportable
          showPageSize
          pageSize={20}
          initialSort={{ key: "quantityOnHand", dir: "asc" }}
          onRowClick={openLedger}
          empty={
            <EmptyState icon="glyph-Boxes" title="No stock items" hint="Add the consumables the property keeps.">
              <Can do="inventory.stock.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add stock item
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="inventory.stock.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Add item
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <Drawer
        open={Boolean(ledger)}
        onClose={() => setLedger(null)}
        title={ledger && !ledger.loading ? ledger.item.name : "Stock ledger"}
        subtitle={ledger && !ledger.loading ? `${ledger.item.quantityOnHand} ${ledger.item.unit} on hand` : undefined}
        width="max-w-xl"
      >
        {ledger?.loading && (
          <p className="py-8 text-center text-sm text-muted">
            <Glyph className="glyph-LoaderCircle animate-spin mr-2" />
            Loading ledger…
          </p>
        )}
        {ledger && !ledger.loading && (
          <>
            <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
              <Glyph className="glyph-Info mt-0.5 text-brand" />
              Each movement records the balance it produced, so the running total on the item can always be checked
              against this list.
            </p>
            {ledger.movements.length === 0 ? (
              <EmptyState icon="glyph-History" title="No movements yet" />
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {ledger.movements.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <Badge tone={TYPE_TONE[m.type]}>{m.type.toLowerCase().replace(/_/g, " ")}</Badge>
                        <span className="tnum text-body font-semibold text-ink">
                          {["ISSUE_OUT", "WASTAGE", "TRANSFER"].includes(m.type) ? "−" : "+"}
                          {num(Number(m.quantity), 0)}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {fmtDate(toIso(m.occurredAt))}
                        {m.vendorName && ` · ${m.vendorName}`}
                        {m.reference && ` · ${m.reference}`}
                        {m.recordedByName && ` · ${m.recordedByName}`}
                      </span>
                      {m.notes && <span className="block text-xs italic text-muted">{m.notes}</span>}
                    </span>
                    <span className="tnum flex-none text-right text-xs">
                      <span className="block font-bold text-ink">{num(Number(m.balanceAfter), 0)}</span>
                      <span className="block text-caption text-muted">balance</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Drawer>

      <CreateStockModal
        open={creating}
        onClose={() => setCreating(false)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <MovementModal
        item={moving}
        onClose={() => setMoving(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setMoving(null);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

function CreateStockModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({ name: "", code: "", category: "", unit: "pcs", reorderLevel: "0", isKitchenItem: false });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createStockItemAction(form);
      if (result.ok) {
        setForm({ ...form, name: "", code: "" });
        onDone(`${result.data.name} added.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a stock item"
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.name.trim().length < 2 || form.code.trim().length < 2}>
            {pending ? "Adding…" : "Add item"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={2}>
        <Field label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Toilet cleaner" />
        </Field>
        <Field label="Code" required>
          <Input value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. TCLEAN" />
        </Field>
      </FormRow>
      <FormRow cols={3}>
        <Field label="Category" required>
          <Input value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Cleaning" />
        </Field>
        <Field label="Unit">
          <Input value={form.unit} onChange={(e) => set({ unit: e.target.value })} placeholder="kg, ltr, pcs" />
        </Field>
        <Field label="Reorder level" hint="Flags low stock">
          <Input value={form.reorderLevel} onChange={(e) => set({ reorderLevel: e.target.value })} inputMode="decimal" />
        </Field>
      </FormRow>
      <label className="mt-2 flex items-center gap-2 text-xs font-medium text-ink-2">
        <input type="checkbox" checked={form.isKitchenItem} onChange={(e) => set({ isKitchenItem: e.target.checked })} />
        Kitchen consumable (shows on the Mess module)
      </label>
    </Modal>
  );
}

function MovementModal({ item, onClose, onDone }) {
  const [form, setForm] = useState({ type: "PURCHASE_IN", quantity: "", unitCost: "", reference: "", notes: "" });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const outward = ["ISSUE_OUT", "WASTAGE", "TRANSFER"].includes(form.type);
  const projected =
    item && form.quantity
      ? Number(item.quantityOnHand) + (outward ? -Number(form.quantity) : Number(form.quantity))
      : null;

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await recordStockMovementAction({
        stockItemId: item.id,
        type: form.type,
        quantity: form.quantity,
        unitCost: form.unitCost || undefined,
        reference: form.reference || undefined,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm({ ...form, quantity: "", unitCost: "", reference: "", notes: "" });
        onDone(`${item.name} now at ${result.data.balanceAfter} ${item.unit}.`);
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title="Record a stock movement"
      subtitle={item ? `${item.name} · ${item.quantityOnHand} ${item.unit} on hand` : undefined}
      width="max-w-md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || !(Number(form.quantity) > 0)}>
            {pending ? "Recording…" : "Record movement"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Type" required>
        <Select value={form.type} onChange={(v) => set({ type: v })} options={MOVEMENT_TYPES} />
      </Field>
      <FormRow cols={2}>
        <Field label="Quantity" required hint={item ? item.unit : undefined}>
          <Input value={form.quantity} onChange={(e) => set({ quantity: e.target.value })} inputMode="decimal" />
        </Field>
        {form.type === "PURCHASE_IN" && (
          <Field label="Unit cost" hint="Updates the last known price">
            <Input value={form.unitCost} onChange={(e) => set({ unitCost: e.target.value })} inputMode="decimal" />
          </Field>
        )}
      </FormRow>
      {projected != null && (
        <p className={`mt-1 rounded-lg px-3 py-2 text-xs font-semibold ${projected < 0 ? "bg-bad-soft text-bad" : "bg-surface-2 text-muted"}`}>
          {projected < 0
            ? `That would take stock to ${projected} — more than is on hand.`
            : `Balance after: ${projected} ${item?.unit}`}
        </p>
      )}
      <Field label="Reference" className="mt-3">
        <Input value={form.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="Bill number, requisition" />
      </Field>
      <Field label="Notes">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
