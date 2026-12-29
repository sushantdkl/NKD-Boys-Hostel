"use client";

import { Glyph } from "@/components/admin/Glyph";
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
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, fmtDate, money } from "@/lib/format";
import {
  createLaundryOrderAction,
  invoiceLaundryAction,
  transitionLaundryAction,
} from "@/server/actions/operations";

/* Laundry tickets, and the button that turns delivered ones into a real
   invoice. An order carries `invoicedAt`, so it can never be billed twice. */

const STATUS_TONE = {
  RECEIVED: "info",
  WASHING: "warn",
  DRYING: "warn",
  IRONING: "warn",
  READY: "ok",
  DELIVERED: "ok",
  CANCELLED: "slate",
};

const NEXT = {
  RECEIVED: "WASHING",
  WASHING: "DRYING",
  DRYING: "IRONING",
  IRONING: "READY",
  READY: "DELIVERED",
};

const NEXT_LABEL = {
  RECEIVED: "Start washing",
  WASHING: "To drying",
  DRYING: "To ironing",
  IRONING: "Mark ready",
  READY: "Deliver",
};

export default function LaundryPanel({ orders, prices, residents, view }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState(null);
  const [billing, setBilling] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const rows =
    view === "delivery" ? orders.filter((o) => ["READY", "DELIVERED"].includes(o.status)) : orders;

  const inProgress = orders.filter((o) => ["RECEIVED", "WASHING", "DRYING", "IRONING"].includes(o.status));
  const ready = orders.filter((o) => o.status === "READY");
  const unbilled = orders.filter((o) => o.status === "DELIVERED" && !o.invoicedAt);
  const unbilledTotal = unbilled.reduce((t, o) => t + Number(o.totalAmount), 0);

  function advance(order) {
    const next = NEXT[order.status];
    if (!next) return;
    startTransition(async () => {
      const result = await transitionLaundryAction({ laundryOrderId: order.id, status: next });
      if (result.ok) {
        pushToast({ tone: "ok", message: `${order.code} moved to ${next.toLowerCase()}.` });
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "code",
      label: "Ticket",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.code}</span>
          <span className="block text-xs text-muted">
            {row.itemCount} item{row.itemCount === 1 ? "" : "s"} · {fmtDate(toIso(row.receivedAt))}
          </span>
        </div>
      ),
    },
    {
      key: "residentName",
      label: "Resident",
      render: (row) => (
        <div>
          <span className="block truncate font-medium text-ink">{row.residentName}</span>
          <span className="block text-xs text-muted">{row.residentCode}</span>
        </div>
      ),
    },
    {
      key: "totalAmount",
      label: "Charge",
      sortValue: (row) => Number(row.totalAmount),
      render: (row) => <span className="tnum text-xs font-semibold text-ink">{exactMoney(row.totalAmount)}</span>,
    },
    {
      key: "expectedDeliveryAt",
      label: "Expected",
      sortValue: (row) => (row.expectedDeliveryAt ? new Date(row.expectedDeliveryAt).getTime() : 0),
      render: (row) => (
        <span className="text-xs">{row.expectedDeliveryAt ? fmtDate(toIso(row.expectedDeliveryAt)) : "—"}</span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase()}</Badge>
          {row.invoicedAt && <Badge tone="ok">billed</Badge>}
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <Can do="laundry.order.manage">
            {NEXT[row.status] && (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => advance(row)}>
                {NEXT_LABEL[row.status]}
              </Button>
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="In progress" value={inProgress.length} tone={inProgress.length ? "warn" : "slate"} icon="glyph-Shirt" />
        <MiniStat label="Ready to collect" value={ready.length} tone={ready.length ? "ok" : "slate"} icon="glyph-PackageOpen" />
        <MiniStat label="Delivered, unbilled" value={unbilled.length} tone={unbilled.length ? "warn" : "ok"} icon="glyph-FileText" />
        <MiniStat label="Unbilled value" value={money(unbilledTotal.toFixed(2), { compact: true })} tone="violet" icon="glyph-Banknote" />
      </KpiRow>

      {unbilled.length > 0 && (
        <Card className="mt-4">
          <SectionTitle title="Delivered but not yet billed" subtitle="Billing raises a real invoice on the resident's account" />
          <ul className="divide-y divide-line rounded-xl border border-line">
            {groupByResident(unbilled).map((group) => (
              <li key={group.residentId} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold text-ink">{group.residentName}</span>
                  <span className="block text-xs text-muted">
                    {group.orders.length} ticket{group.orders.length === 1 ? "" : "s"} · {group.orders.map((o) => o.code).join(", ")}
                  </span>
                </span>
                <span className="flex flex-none items-center gap-2">
                  <span className="tnum text-sm font-bold text-ink">{exactMoney(group.total.toFixed(2))}</span>
                  <Can do="billing.invoice.issue">
                    <Button size="sm" variant="outline" onClick={() => setBilling(group)}>
                      Bill it
                    </Button>
                  </Can>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card padded={false} className="mt-4">
        <DataTable
          title={view === "delivery" ? "Ready and delivered" : "Laundry orders"}
          rows={rows}
          columns={columns}
          searchable
          searchKeys={["code", "residentName", "residentCode"]}
          searchPlaceholder="Ticket, resident or code…"
          exportable
          pageSize={20}
          onRowClick={setDetail}
          empty={
            <EmptyState icon="glyph-Shirt" title="No laundry orders" hint="Take in a resident's laundry to start a ticket.">
              <Can do="laundry.order.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Take in laundry
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="laundry.order.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Take in
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.code}
        subtitle={detail ? detail.residentName : undefined}
        width="max-w-md"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={STATUS_TONE[detail.status]}>{detail.status.toLowerCase()}</Badge>
              {detail.invoicedAt && <Badge tone="ok">billed</Badge>}
            </div>
            <DetailList
              cols={2}
              items={[
                { label: "Taken in", value: fmtDate(toIso(detail.receivedAt)) },
                { label: "Expected", value: detail.expectedDeliveryAt ? fmtDate(toIso(detail.expectedDeliveryAt)) : "—" },
                { label: "Delivered", value: detail.deliveredAt ? fmtDate(toIso(detail.deliveredAt)) : "Not yet" },
                { label: "Taken by", value: detail.createdByName ?? "—" },
              ]}
            />
            <div className="rounded-xl border border-line">
              <p className="border-b border-line px-4 py-2.5 text-xs font-semibold text-ink-2">Items</p>
              <ul className="divide-y divide-line">
                {detail.items.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-body">
                    <span>
                      {i.description}
                      <span className="ml-2 text-xs text-muted">
                        {i.quantity} × {exactMoney(i.unitPrice)}
                      </span>
                    </span>
                    <span className="tnum font-semibold text-ink">{exactMoney(i.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between border-t border-line bg-surface-2 px-4 py-3">
                <span className="text-body font-bold text-ink">Total</span>
                <span className="tnum font-bold text-ink">{exactMoney(detail.totalAmount)}</span>
              </div>
            </div>
            {detail.notes && <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-xs text-muted">{detail.notes}</p>}
          </div>
        )}
      </Drawer>

      <TakeInModal
        open={creating}
        onClose={() => setCreating(false)}
        prices={prices}
        residents={residents}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <BillModal
        group={billing}
        onClose={() => setBilling(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setBilling(null);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

function groupByResident(orders) {
  const map = new Map();
  for (const order of orders) {
    const entry = map.get(order.residentId) ?? {
      residentId: order.residentId,
      residentName: order.residentName,
      orders: [],
      total: 0,
    };
    entry.orders.push(order);
    entry.total += Number(order.totalAmount);
    map.set(order.residentId, entry);
  }
  return [...map.values()];
}

function TakeInModal({ open, onClose, prices, residents, onDone }) {
  const emptyLine = () => ({ itemPriceId: "", description: "", quantity: "1", unitPrice: "" });
  const [residentId, setResidentId] = useState("");
  const [lines, setLines] = useState([emptyLine()]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const total = lines.reduce((t, l) => t + Math.round((Number(l.unitPrice) || 0) * 100) * (Number(l.quantity) || 0), 0);

  function pickPrice(index, priceId) {
    const price = prices.find((p) => p.id === priceId);
    setLines((ls) =>
      ls.map((l, i) =>
        i === index
          ? { ...l, itemPriceId: priceId, description: price?.name ?? l.description, unitPrice: price?.unitPrice ?? l.unitPrice }
          : l
      )
    );
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createLaundryOrderAction({
        residentId,
        items: lines.map((l) => ({
          itemPriceId: l.itemPriceId || undefined,
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
        })),
        notes: notes || undefined,
      });
      if (result.ok) {
        setLines([emptyLine()]);
        setNotes("");
        onDone(`Ticket ${result.data.code} for ${money(result.data.totalAmount)}.`);
      } else setError(result.error);
    });
  }

  const valid = residentId && lines.every((l) => l.description.trim().length >= 1 && Number(l.unitPrice) > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Take in laundry"
      width="max-w-xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || pending}>
            {pending ? "Saving…" : "Create ticket"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <Field label="Resident" required>
        <Select
          value={residentId}
          onChange={setResidentId}
          options={[{ value: "", label: "Choose…" }, ...residents.map((r) => ({ value: r.id, label: `${r.fullName} (${r.code})` }))]}
        />
      </Field>

      <p className="mb-2 mt-4 text-xs font-semibold text-ink-2">Items</p>
      <div className="space-y-2">
        {lines.map((line, index) => (
          <div key={index} className="rounded-lg border border-line p-3">
            <FormRow cols={2}>
              <Field label="Item">
                <Select
                  value={line.itemPriceId}
                  onChange={(v) => pickPrice(index, v)}
                  options={[
                    { value: "", label: "Custom item" },
                    ...prices.map((p) => ({ value: p.id, label: `${p.name} — ${money(p.unitPrice)}` })),
                  ]}
                />
              </Field>
              <Field label="Description" required>
                <Input
                  value={line.description}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, description: e.target.value } : l)))}
                />
              </Field>
            </FormRow>
            <FormRow cols={2}>
              <Field label="Quantity" required>
                <Input
                  value={line.quantity}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l)))}
                  type="number"
                  min="1"
                />
              </Field>
              <Field label="Unit price" required>
                <Input
                  value={line.unitPrice}
                  onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, unitPrice: e.target.value } : l)))}
                  inputMode="decimal"
                />
              </Field>
            </FormRow>
            {lines.length > 1 && (
              <button
                type="button"
                className="mt-2 text-xs text-muted transition hover:text-bad"
                onClick={() => setLines((ls) => ls.filter((_, i) => i !== index))}
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Button size="sm" variant="outline" icon="glyph-Plus" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          Add item
        </Button>
        <span className="tnum text-sm font-bold text-ink">{exactMoney((total / 100).toFixed(2))}</span>
      </div>

      <Field label="Notes" className="mt-4">
        <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  );
}

function BillModal({ group, onClose, onDone }) {
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await invoiceLaundryAction({ residentId: group.residentId, dueDate });
      if (result.ok) onDone(`Invoice ${result.data.number} raised for ${money(result.data.total)}.`);
      else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(group)}
      onClose={onClose}
      title="Bill this laundry"
      subtitle={group ? `${group.residentName} · ${group.orders.length} ticket(s)` : undefined}
      width="max-w-sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Billing…" : "Raise invoice"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        This raises a real invoice on the resident&apos;s account. Each ticket is stamped as billed, so it can never be
        charged twice.
      </p>
      <Field label="Due date" required>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
        />
      </Field>
      {group && (
        <p className="mt-3 flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <span className="font-semibold text-muted">Total</span>
          <span className="tnum font-bold text-ink">{exactMoney(group.total.toFixed(2))}</span>
        </p>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
