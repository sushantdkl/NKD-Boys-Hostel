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
import { exactMoney, fmtDate, money, num } from "@/lib/format";
import { createPurchaseOrderAction, receivePurchaseOrderAction } from "@/server/actions/operations";

/* Purchase orders, and the receipt that actually moves inventory: stock lines
   create a movement, asset lines create individually tracked records. */

const STATUS_TONE = {
  DRAFT: "slate",
  ISSUED: "info",
  PARTIALLY_RECEIVED: "warn",
  RECEIVED: "ok",
  CANCELLED: "slate",
};

const SETTLE_TONE = { UNPAID: "bad", PARTIAL: "warn", PAID: "ok" };

const today = () => new Date().toISOString().slice(0, 10);

export default function PurchaseOrdersPanel({ orders, vendors, stock, categories }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState(null);
  const [receiving, setReceiving] = useState(null);
  const [toast, pushToast] = useToast();

  const outstanding = orders.reduce((t, o) => t + Number(o.outstanding), 0);
  const awaitingDelivery = orders.filter((o) => ["ISSUED", "PARTIALLY_RECEIVED"].includes(o.status));

  const columns = [
    {
      key: "number",
      label: "Order",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.number}</span>
          <span className="block text-xs text-muted">
            {row.itemCount} line{row.itemCount === 1 ? "" : "s"} · {fmtDate(toIso(row.orderDate))}
          </span>
        </div>
      ),
    },
    { key: "vendorName", label: "Vendor", render: (row) => <span className="text-xs">{row.vendorName}</span> },
    {
      key: "grandTotal",
      label: "Total",
      sortValue: (row) => Number(row.grandTotal),
      render: (row) => <span className="tnum text-xs font-semibold text-ink">{exactMoney(row.grandTotal)}</span>,
    },
    {
      key: "outstanding",
      label: "Owed",
      sortValue: (row) => Number(row.outstanding),
      render: (row) => (
        <span className={`tnum text-xs ${Number(row.outstanding) > 0 ? "font-semibold text-bad" : "text-muted"}`}>
          {exactMoney(row.outstanding)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Badge tone={STATUS_TONE[row.status]}>{row.status.toLowerCase().replace(/_/g, " ")}</Badge>
          <Badge tone={SETTLE_TONE[row.settlementStatus]}>{row.settlementStatus.toLowerCase()}</Badge>
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) =>
        ["ISSUED", "PARTIALLY_RECEIVED"].includes(row.status) ? (
          <div className="flex justify-end">
            <Can do="accounts.po.manage">
              <Button size="sm" variant="outline" icon="glyph-PackagePlus" onClick={() => setReceiving(row)}>
                Receive
              </Button>
            </Can>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <KpiRow cols={4}>
        <MiniStat label="Orders" value={orders.length} tone="slate" icon="glyph-FileText" />
        <MiniStat label="Awaiting delivery" value={awaitingDelivery.length} tone={awaitingDelivery.length ? "warn" : "ok"} icon="glyph-Truck" />
        <MiniStat label="Owed to vendors" value={money(outstanding.toFixed(2), { compact: true })} tone={outstanding > 0 ? "bad" : "ok"} icon="glyph-HandCoins" />
        <MiniStat label="Vendors" value={vendors.length} tone="slate" icon="glyph-Truck" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Purchase orders"
          rows={orders}
          columns={columns}
          searchable
          searchKeys={["number", "vendorName"]}
          searchPlaceholder="Order number or vendor…"
          exportable
          pageSize={20}
          onRowClick={setDetail}
          empty={
            <EmptyState icon="glyph-FileText" title="No purchase orders" hint="Raise one to order stock or furniture from a vendor.">
              <Can do="accounts.po.manage">
                <Button icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Raise an order
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="accounts.po.manage">
                <Button size="sm" icon="glyph-Plus" onClick={() => setCreating(true)}>
                  Raise order
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <Drawer
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.number}
        subtitle={detail ? detail.vendorName : undefined}
        width="max-w-xl"
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={STATUS_TONE[detail.status]}>{detail.status.toLowerCase().replace(/_/g, " ")}</Badge>
              <Badge tone={SETTLE_TONE[detail.settlementStatus]}>{detail.settlementStatus.toLowerCase()}</Badge>
            </div>
            <DetailList
              cols={2}
              items={[
                { label: "Ordered", value: fmtDate(toIso(detail.orderDate)) },
                { label: "Expected", value: detail.expectedDeliveryDate ? fmtDate(toIso(detail.expectedDeliveryDate)) : "—" },
                { label: "Delivered", value: detail.deliveredAt ? fmtDate(toIso(detail.deliveredAt)) : "Not yet" },
                { label: "Raised by", value: detail.createdByName ?? "—" },
              ]}
            />
            <div className="rounded-xl border border-line">
              <p className="border-b border-line px-4 py-2.5 text-xs font-semibold text-ink-2">Lines</p>
              <ul className="divide-y divide-line">
                {detail.items.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-body">
                    <span className="min-w-0">
                      <span className="block truncate text-ink">{i.description}</span>
                      <span className="block text-xs text-muted">
                        {num(Number(i.receivedQuantity), 0)} of {num(Number(i.quantity), 0)} {i.unit} received ·{" "}
                        {exactMoney(i.unitCost)} each
                      </span>
                    </span>
                    <span className="tnum flex-none font-semibold text-ink">{exactMoney(i.lineTotal)}</span>
                  </li>
                ))}
              </ul>
              <div className="space-y-1 border-t border-line bg-surface-2 px-4 py-3 text-body">
                <Row label="Subtotal" value={exactMoney(detail.subtotal)} />
                {Number(detail.taxTotal) > 0 && <Row label="VAT" value={exactMoney(detail.taxTotal)} />}
                <Row label="Total" value={exactMoney(detail.grandTotal)} bold />
                <Row label="Outstanding" value={exactMoney(detail.outstanding)} tone={Number(detail.outstanding) > 0 ? "bad" : "ok"} />
              </div>
            </div>
          </div>
        )}
      </Drawer>

      <CreateOrderModal
        open={creating}
        onClose={() => setCreating(false)}
        vendors={vendors}
        stock={stock}
        categories={categories}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setCreating(false);
          router.refresh();
        }}
      />

      <ReceiveModal
        order={receiving}
        onClose={() => setReceiving(null)}
        onDone={(message) => {
          pushToast({ tone: "ok", message });
          setReceiving(null);
          router.refresh();
        }}
      />

      <Toast toast={toast} />
    </>
  );
}

function Row({ label, value, bold, tone }) {
  const toneClass = tone === "ok" ? "text-ok" : tone === "bad" ? "text-bad" : "text-ink";
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={bold ? "font-bold text-ink" : "text-muted"}>{label}</span>
      <span className={`tnum ${bold ? "font-bold" : "font-semibold"} ${toneClass}`}>{value}</span>
    </div>
  );
}

function CreateOrderModal({ open, onClose, vendors, stock, categories, onDone }) {
  const emptyLine = () => ({ kind: "STOCK", stockItemId: "", assetCategoryId: "", description: "", quantity: "1", unit: "pcs", unitCost: "" });
  const [vendorId, setVendorId] = useState("");
  const [orderDate, setOrderDate] = useState(today);
  const [taxRate, setTaxRate] = useState("0.00");
  const [lines, setLines] = useState([emptyLine()]);
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const total = lines.reduce((t, l) => t + Math.round((Number(l.unitCost) || 0) * 100) * (Number(l.quantity) || 0), 0);
  const grand = total + Math.round((total * Number(taxRate)) / 100);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createPurchaseOrderAction({
        vendorId,
        orderDate,
        taxRate,
        items: lines.map((l) => ({
          stockItemId: l.kind === "STOCK" ? l.stockItemId || undefined : undefined,
          assetCategoryId: l.kind === "ASSET" ? l.assetCategoryId || undefined : undefined,
          description: l.description,
          quantity: l.quantity,
          unit: l.unit,
          unitCost: l.unitCost,
        })),
      });
      if (result.ok) {
        setLines([emptyLine()]);
        onDone(`Order ${result.data.number} raised for ${money(result.data.grandTotal)}.`);
      } else setError(result.error);
    });
  }

  const valid = vendorId && lines.every((l) => l.description.trim().length >= 2 && Number(l.unitCost) > 0 && Number(l.quantity) > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Raise a purchase order"
      subtitle="Receiving it later moves stock and creates assets automatically"
      width="max-w-3xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!valid || pending}>
            {pending ? "Raising…" : "Raise order"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <FormRow cols={3}>
        <Field label="Vendor" required>
          <Select
            value={vendorId}
            onChange={setVendorId}
            options={[{ value: "", label: "Choose…" }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]}
          />
        </Field>
        <Field label="Order date" required>
          <input
            type="date"
            value={orderDate}
            onChange={(e) => setOrderDate(e.target.value)}
            className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
          />
        </Field>
        <Field label="VAT">
          <Select
            value={taxRate}
            onChange={setTaxRate}
            options={[
              { value: "0.00", label: "No VAT" },
              { value: "13.00", label: "13% VAT" },
            ]}
          />
        </Field>
      </FormRow>

      <p className="mb-2 mt-4 text-xs font-semibold text-ink-2">Lines</p>
      <div className="space-y-2">
        {lines.map((line, index) => (
          <div key={index} className="rounded-lg border border-line p-3">
            <FormRow cols={2}>
              <Field label="What is it?">
                <Select
                  value={line.kind}
                  onChange={(v) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, kind: v, stockItemId: "", assetCategoryId: "" } : l)))}
                  options={[
                    { value: "STOCK", label: "Consumable stock" },
                    { value: "ASSET", label: "Tracked asset" },
                  ]}
                />
              </Field>
              <Field label={line.kind === "STOCK" ? "Stock item" : "Asset category"}>
                <Select
                  value={line.kind === "STOCK" ? line.stockItemId : line.assetCategoryId}
                  onChange={(v) =>
                    setLines((ls) =>
                      ls.map((l, i) =>
                        i === index ? { ...l, [line.kind === "STOCK" ? "stockItemId" : "assetCategoryId"]: v } : l
                      )
                    )
                  }
                  options={[
                    { value: "", label: "Not linked" },
                    ...(line.kind === "STOCK" ? stock : categories).map((o) => ({ value: o.id, label: o.name })),
                  ]}
                />
              </Field>
            </FormRow>
            <Field label="Description" required>
              <Input
                value={line.description}
                onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, description: e.target.value } : l)))}
                placeholder="e.g. 25kg basmati rice"
              />
            </Field>
            <FormRow cols={3}>
              <Field label="Quantity" required>
                <Input value={line.quantity} onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, quantity: e.target.value } : l)))} />
              </Field>
              <Field label="Unit">
                <Input value={line.unit} onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, unit: e.target.value } : l)))} />
              </Field>
              <Field label="Unit cost" required>
                <Input value={line.unitCost} onChange={(e) => setLines((ls) => ls.map((l, i) => (i === index ? { ...l, unitCost: e.target.value } : l)))} />
              </Field>
            </FormRow>
            {lines.length > 1 && (
              <button
                type="button"
                className="mt-2 text-xs text-muted transition hover:text-bad"
                onClick={() => setLines((ls) => ls.filter((_, i) => i !== index))}
              >
                Remove line
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <Button size="sm" variant="outline" icon="glyph-Plus" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          Add line
        </Button>
        <span className="tnum text-sm font-bold text-ink">Total {exactMoney((grand / 100).toFixed(2))}</span>
      </div>
    </Modal>
  );
}

function ReceiveModal({ order, onClose, onDone }) {
  const [deliveredAt, setDeliveredAt] = useState(today);
  const [quantities, setQuantities] = useState({});
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const received = Object.entries(quantities)
        .filter(([, q]) => Number(q) > 0)
        .map(([itemId, quantity]) => ({ itemId, quantity }));
      const result = await receivePurchaseOrderAction({
        purchaseOrderId: order.id,
        deliveredAt,
        received,
      });
      if (result.ok) {
        setQuantities({});
        onDone(
          `Received: ${result.data.stockMovements} stock line(s), ${result.data.assetsCreated} asset(s).`
        );
      } else setError(result.error);
    });
  }

  return (
    <Modal
      open={Boolean(order)}
      onClose={onClose}
      title="Receive delivery"
      subtitle={order ? `${order.number} · ${order.vendorName}` : undefined}
      width="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? "Receiving…" : "Receive"}
          </Button>
        </>
      }
    >
      {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}
      <p className="mb-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
        <Glyph className="glyph-Info mt-0.5 text-brand" />
        Receiving actually moves inventory: stock lines raise a movement and update the balance, and asset lines create
        one tracked record per unit. Leave a quantity blank to receive the whole outstanding amount.
      </p>
      <Field label="Delivered on" required>
        <input
          type="date"
          value={deliveredAt}
          onChange={(e) => setDeliveredAt(e.target.value)}
          className="h-control w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink outline-none focus:border-brand"
        />
      </Field>
      {order && (
        <ul className="mt-3 divide-y divide-line rounded-xl border border-line">
          {order.items.map((item) => {
            const outstanding = Number(item.quantity) - Number(item.receivedQuantity);
            return (
              <li key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-body text-ink">{item.description}</span>
                  <span className="block text-xs text-muted">
                    {outstanding > 0 ? `${num(outstanding, 0)} ${item.unit} outstanding` : "Fully received"}
                  </span>
                </span>
                {outstanding > 0 && (
                  <Input
                    className="w-24 flex-none"
                    placeholder={String(outstanding)}
                    value={quantities[item.id] ?? ""}
                    onChange={(e) => setQuantities((q) => ({ ...q, [item.id]: e.target.value }))}
                    inputMode="decimal"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

function toIso(value) {
  if (!value) return null;
  return typeof value === "string" ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
}
