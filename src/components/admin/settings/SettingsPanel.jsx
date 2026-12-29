"use client";

import { Glyph } from "@/components/admin/Glyph";
import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  Field,
  FormRow,
  Input,
  SectionTitle,
  Select,
  Textarea,
  Toast,
  Toggle,
  Toolbar,
  useToast,
} from "@/components/admin/ui";
import { Can, useCan } from "@/components/admin/ViewerContext";
import { updateOrganizationAction, updateSettingsAction } from "@/server/actions/admin";

/* Settings.

   These are the values the rest of the system reads at runtime — VAT rate,
   billing day, late fees, notice period. Changing one is recorded in the audit
   trail with its before and after, because "why did last month bill
   differently?" is a question somebody will eventually ask.

   Nothing here is free text pretending to be a number: each setting carries
   its own type, and the input matches it. */

const PROVINCES = ["Koshi", "Madhesh", "Bagmati", "Gandaki", "Lumbini", "Karnali", "Sudurpashchim"];

const CATEGORY_ICON = {
  billing: "glyph-ReceiptText",
  residents: "glyph-Users",
  attendance: "glyph-ClipboardCheck",
  display: "glyph-Monitor",
  mess: "glyph-Utensils",
  operations: "glyph-Wrench",
  security: "glyph-ShieldCheck",
  general: "glyph-Settings",
};

const iconFor = (category) => CATEGORY_ICON[String(category).toLowerCase()] ?? "glyph-Settings";

export default function SettingsPanel({ settings, organization }) {
  const canManage = useCan("settings.setting.manage");

  return (
    <>
      <OrganizationForm organization={organization} canManage={canManage} />
      <SettingsForm settings={settings} canManage={canManage} />

      {!canManage && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <Glyph className="glyph-Lock mt-0.5 text-brand" />
          You can read these settings but not change them. Changing settings needs the settings management permission —
          and every change is recorded against the person who made it.
        </p>
      )}
    </>
  );
}

function OrganizationForm({ organization, canManage }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: organization.name ?? "",
    legalName: organization.legalName ?? "",
    panNo: organization.panNo ?? "",
    vatNo: organization.vatNo ?? "",
    regNo: organization.regNo ?? "",
    email: organization.email ?? "",
    phone: organization.phone ?? "",
    province: organization.province ?? "",
    district: organization.district ?? "",
    municipality: organization.municipality ?? "",
    ward: organization.ward ?? "",
    tole: organization.tole ?? "",
    vatRate: organization.vatRate ?? "13.00",
  });
  const [error, setError] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  function submit() {
    setError(null);
    startTransition(async () => {
      const payload = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? undefined : v]));
      const result = await updateOrganizationAction({ ...payload, name: form.name, vatRate: form.vatRate });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Saved. VAT is now ${result.data.vatRate}%.` });
        router.refresh();
      } else {
        setError(result.error);
        pushToast({ tone: "bad", message: result.error.message });
      }
    });
  }

  return (
    <>
      <SectionTitle
        title="Organisation"
        subtitle="What appears on invoices and receipts. The VAT rate here is the one billing applies."
      >
        <Can do="settings.setting.manage">
          <Toolbar>
            <Button size="sm" icon="glyph-Save" onClick={submit} disabled={pending || form.name.trim().length < 2}>
              {pending ? "Saving…" : "Save organisation"}
            </Button>
          </Toolbar>
        </Can>
      </SectionTitle>

      <Card className="mt-3">
        {error && <p role="alert" className="mb-3 rounded-lg bg-bad-soft px-3 py-2.5 text-xs text-bad">{error.message}</p>}

        <FormRow cols={2}>
          <Field label="Name" required>
            <Input value={form.name} disabled={!canManage} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Legal name" hint="If it differs from the trading name.">
            <Input value={form.legalName} disabled={!canManage} onChange={(e) => set({ legalName: e.target.value })} />
          </Field>
        </FormRow>

        <FormRow cols={4}>
          <Field label="PAN" hint="9 digits.">
            <Input value={form.panNo} disabled={!canManage} onChange={(e) => set({ panNo: e.target.value })} />
          </Field>
          <Field label="VAT number">
            <Input value={form.vatNo} disabled={!canManage} onChange={(e) => set({ vatNo: e.target.value })} />
          </Field>
          <Field label="Registration no.">
            <Input value={form.regNo} disabled={!canManage} onChange={(e) => set({ regNo: e.target.value })} />
          </Field>
          <Field label="VAT rate (%)" hint="Applied to taxable invoice lines.">
            <Input
              inputMode="decimal"
              value={form.vatRate}
              disabled={!canManage}
              onChange={(e) => set({ vatRate: e.target.value })}
            />
          </Field>
        </FormRow>

        <FormRow cols={2}>
          <Field label="Email">
            <Input value={form.email} disabled={!canManage} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label="Phone" hint="Nepal numbers, e.g. +9779801234567">
            <Input value={form.phone} disabled={!canManage} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
        </FormRow>

        <FormRow cols={3}>
          <Field label="Province">
            <Select
              value={form.province}
              disabled={!canManage}
              onChange={(v) => set({ province: v })}
              options={[{ value: "", label: "Not stated" }, ...PROVINCES.map((p) => ({ value: p, label: p }))]}
            />
          </Field>
          <Field label="District">
            <Input value={form.district} disabled={!canManage} onChange={(e) => set({ district: e.target.value })} />
          </Field>
          <Field label="Municipality">
            <Input
              value={form.municipality}
              disabled={!canManage}
              onChange={(e) => set({ municipality: e.target.value })}
            />
          </Field>
        </FormRow>

        <FormRow cols={2}>
          <Field label="Ward">
            <Input value={form.ward} disabled={!canManage} onChange={(e) => set({ ward: e.target.value })} />
          </Field>
          <Field label="Tole">
            <Input value={form.tole} disabled={!canManage} onChange={(e) => set({ tole: e.target.value })} />
          </Field>
        </FormRow>

        <p className="mt-3 text-caption text-faint">
          Currency is {organization.currency} throughout; amounts are stored as decimals, never floats.
        </p>
      </Card>

      <Toast toast={toast} />
    </>
  );
}

function SettingsForm({ settings, canManage }) {
  const router = useRouter();
  const [values, setValues] = useState(() => Object.fromEntries(settings.map((s) => [s.key, s.value])));
  const [approvalReference, setApprovalReference] = useState("");
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const grouped = useMemo(() => {
    const map = new Map();
    for (const setting of settings) {
      const category = setting.category ?? "general";
      if (!map.has(category)) map.set(category, []);
      map.get(category).push(setting);
    }
    return [...map.entries()];
  }, [settings]);

  const dirty = settings.filter((s) => values[s.key] !== s.value);

  function save() {
    if (dirty.length === 0) return;
    startTransition(async () => {
      const result = await updateSettingsAction({
        settings: dirty.map((s) => ({ key: s.key, value: values[s.key] })),
        approvalReference,
      });
      if (result.ok) {
        setApprovalReference("");
        pushToast({ tone: "ok", message: `${result.data.changed} setting(s) saved.` });
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  function reset() {
    setValues(Object.fromEntries(settings.map((s) => [s.key, s.value])));
  }

  return (
    <>
      <SectionTitle
        title="System settings"
        subtitle="Read at runtime by billing, admissions and operations. Every change is audited."
      >
        <Can do="settings.setting.manage">
          <Toolbar>
            {dirty.length > 0 && (
              <Button size="sm" variant="ghost" onClick={reset} disabled={pending}>
                Discard changes
              </Button>
            )}
            <Button size="sm" icon="glyph-Save" onClick={save} disabled={pending || dirty.length === 0}>
              {pending ? "Saving…" : dirty.length > 0 ? `Save ${dirty.length} change(s)` : "No changes"}
            </Button>
          </Toolbar>
        </Can>
      </SectionTitle>

      {canManage && dirty.length > 0 && (
        <Card className="mt-3">
          <Field label="Approval reference" hint="Optional. Stored with this change in the history.">
            <Input value={approvalReference} maxLength={120} onChange={(e) => setApprovalReference(e.target.value)} />
          </Field>
        </Card>
      )}

      <div className="mt-3 space-y-3">
        {grouped.map(([category, items]) => (
          <Card key={category}>
            <p className="mb-3 flex items-center gap-2 text-sm font-semibold capitalize text-ink">
              <Glyph className={`${iconFor(category)} text-brand`} />
              {category.replace(/_/g, " ")}
              <Badge tone="slate">{items.length}</Badge>
            </p>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {items.map((setting) => (
                <SettingField
                  key={setting.key}
                  setting={setting}
                  value={values[setting.key]}
                  changed={values[setting.key] !== setting.value}
                  disabled={!canManage}
                  onChange={(value) => setValues((v) => ({ ...v, [setting.key]: value }))}
                />
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Toast toast={toast} />
    </>
  );
}

function SettingField({ setting, value, changed, disabled, onChange }) {
  const hint = [setting.description, changed ? `was “${setting.value}”` : null].filter(Boolean).join(" · ");

  if (setting.valueType === "BOOLEAN") {
    return (
      <div className="rounded-lg border border-line px-3 py-2.5">
        <Toggle
          checked={value === "true"}
          onChange={disabled ? undefined : (next) => onChange(next ? "true" : "false")}
          label={setting.label ?? setting.key}
          hint={hint || setting.key}
        />
      </div>
    );
  }

  if (setting.valueType === "JSON") {
    return (
      <Field label={setting.label ?? setting.key} hint={hint || setting.key}>
        <Textarea rows={3} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      </Field>
    );
  }

  const numeric = setting.valueType === "NUMBER" || setting.valueType === "DECIMAL";

  return (
    <Field label={setting.label ?? setting.key} hint={hint || setting.key}>
      <Input
        inputMode={numeric ? "decimal" : undefined}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={changed ? "border-brand" : undefined}
      />
    </Field>
  );
}
