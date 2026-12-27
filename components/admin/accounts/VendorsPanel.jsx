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
  Textarea,
  Toast,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { exactMoney, money } from "@/lib/format";
import { createVendorAction } from "@/lib/server/actions/accounts";

/* Vendors and what is still owed to each, folded from unpaid expenses and
   unsettled purchase orders. */

export default function VendorsPanel({ vendors }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [toast, pushToast] = useToast();

  const owing = vendors.filter((v) => Number(v.outstanding) > 0);
  const totalOwed = vendors.reduce((t, v) => t + Number(v.outstanding), 0);

  const columns = [
    {
      key: "name",
      label: "Vendor",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">{row.name}</span>
          <span className="block text-xs text-muted">
            {row.code}
            {row.category && ` · ${row.category}`}
          </span>
        </div>
      ),
    },
    {
      key: "contactPerson",
      label: "Contact",
      render: (row) => (
        <div>
          <span className="block text-xs text-ink">{row.contactPerson ?? "—"}</span>
          <span className="block text-xs text-muted">{row.phone ?? row.email ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "panNo",
      label: "PAN / VAT",
      render: (row) => (
        <div>
          <span className="tnum block text-xs">{row.panNo ?? "—"}</span>
          {row.isVatRegistered && <Badge tone="info">VAT registered</Badge>}
        </div>
      ),
    },
    {
      key: "creditDays",
      label: "Terms",
      render: (row) => <span className="text-xs text-muted">{row.creditDays > 0 ? `${row.creditDays} days` : "On delivery"}</span>,
    },
    {
      key: "outstanding",
      label: "Owed",
      sortValue: (row) => Number(row.outstanding),
      render: (row) =>
        Number(row.outstanding) > 0 ? (
          <span className="tnum text-xs font-semibold text-bad">{exactMoney(row.outstanding)}</span>
        ) : (
          <span className="text-xs text-muted">Settled</span>
        ),
    },
    {
      key: "expenseCount",
      label: "Records",
      render: (row) => (
        <span className="text-xs text-muted">
          {row.expenseCount} expense{row.expenseCount === 1 ? "" : "s"}
        </span>
      ),
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Vendors" value={vendors.length} tone="slate" icon="fa-truck-field" />
        <MiniStat label="With balances owing" value={owing.length} tone={owing.length ? "warn" : "ok"} icon="fa-file-invoice" />
        <MiniStat label="Total owed" value={money(totalOwed.toFixed(2), { compact: true })} tone={totalOwed > 0 ? "bad" : "ok"} icon="fa-hand-holding-dollar" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Vendors"
          rows={vendors}
          columns={columns}
          searchable
          searchKeys={["name", "code", "category", "contactPerson", "panNo"]}
          searchPlaceholder="Name, code, category or PAN…"
          exportable
          pageSize={20}
          initialSort={{ key: "outstanding", dir: "desc" }}
          empty={
            <EmptyState
              icon="fa-truck-field"
              title="No vendors yet"
              hint="Add the suppliers the property buys from, so expenses and purchase orders can be attributed."
            >
              <Can do="accounts.vendor.manage">
                <Button icon="fa-plus" onClick={() => setCreating(true)}>
                  Add a vendor
                </Button>
              </Can>
            </EmptyState>
          }
          actions={
            <Toolbar>
              <Can do="accounts.vendor.manage">
                <Button size="sm" icon="fa-plus" onClick={() => setCreating(true)}>
                  Add vendor
                </Button>
              </Can>
            </Toolbar>
          }
        />
      </Card>

      <CreateVendorModal
        open={creating}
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

function CreateVendorModal({ open, onClose, onDone }) {
  const [form, setForm] = useState({
    name: "",
    code: "",
    category: "",
    contactPerson: "",
    phone: "",
    email: "",
    panNo: "",
    isVatRegistered: false,
    creditDays: "0",
    notes: "",
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await createVendorAction({
        name: form.name,
        code: form.code,
        category: form.category || undefined,
        contactPerson: form.contactPerson || undefined,
        phone: form.phone || undefined,
        email: form.email || undefined,
        panNo: form.panNo || undefined,
        isVatRegistered: form.isVatRegistered,
        creditDays: form.creditDays,
        notes: form.notes || undefined,
      });
      if (result.ok) {
        setForm({ ...form, name: "", code: "", contactPerson: "", phone: "", email: "", panNo: "", notes: "" });
        onDone(`Vendor ${result.data.name} added.`);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a vendor"
      width="max-w-xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending || form.name.trim().length < 2 || form.code.trim().length < 2}>
            {pending ? "Adding…" : "Add vendor"}
          </Button>
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs leading-relaxed text-bad">
          <p className="font-semibold">{error.message}</p>
          {error.fields && (
            <ul className="mt-1.5 ml-4 list-disc">
              {Object.entries(error.fields).map(([f, m]) => (
                <li key={f}>
                  {f}: {m.join(" ")}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <FormRow cols={2}>
        <Field label="Name" required>
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Baneshwor Traders" />
        </Field>
        <Field label="Code" required hint="Short and unique">
          <Input value={form.code} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. BNTR" />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Category">
          <Input value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Groceries" />
        </Field>
        <Field label="Contact person">
          <Input value={form.contactPerson} onChange={(e) => set({ contactPerson: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="Phone" hint="Nepali number">
          <Input value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="9841234567" inputMode="tel" />
        </Field>
        <Field label="Email">
          <Input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      </FormRow>

      <FormRow cols={2}>
        <Field label="PAN / VAT number" hint="9 digits">
          <Input value={form.panNo} onChange={(e) => set({ panNo: e.target.value })} placeholder="601234567" inputMode="numeric" />
        </Field>
        <Field label="Credit days" hint="0 means payment on delivery">
          <Input value={form.creditDays} onChange={(e) => set({ creditDays: e.target.value })} type="number" min="0" max="180" />
        </Field>
      </FormRow>

      <label className="mt-2 flex items-center gap-2 text-xs font-medium text-ink-2">
        <input type="checkbox" checked={form.isVatRegistered} onChange={(e) => set({ isVatRegistered: e.target.checked })} />
        VAT registered
      </label>

      <Field label="Notes" className="mt-3">
        <Textarea rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </Modal>
  );
}
