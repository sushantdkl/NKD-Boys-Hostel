"use client";

import React from "react";
import { Badge, Button, Card, DetailList, EmptyState, SectionTitle } from "@/components/admin/ui";

/* Read-only here on purpose. These are system settings, and they are edited in
   one place — Settings — where the permission check and the audit entry that
   changing a tax rate deserves already live. Showing them here saves a trip
   without giving billing a second way to change them. */

export default function TaxPanel({ organization, settings }) {
  if (!organization) {
    return (
      <Card>
        <EmptyState icon="fa-building" title="No organisation configured" hint="Run the seed to create the property record." />
      </Card>
    );
  }

  const billing = settings.filter((s) => s.category === "Billing");
  const general = settings.filter((s) => s.category === "General");

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Tax registration" subtitle="Nepal PAN and VAT details printed on invoices" />
        <DetailList
          cols={2}
          items={[
            { label: "Legal name", value: organization.legalName ?? organization.name },
            { label: "PAN", value: organization.panNo ?? "—" },
            { label: "VAT number", value: organization.vatNo ?? "Not VAT registered" },
            { label: "Registration", value: organization.regNo ?? "—" },
            { label: "Currency", value: organization.currency },
            { label: "Standard VAT rate", value: `${organization.vatRate}%` },
          ]}
        />
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <i className="fas fa-circle-info mt-0.5 text-brand" />
          Nepal charges 13% VAT, but hostel accommodation for residents is normally exempt. Each invoice snapshots the
          rate it was raised under, so changing this later can never rewrite a document already issued.
        </p>
      </Card>

      <Card>
        <SectionTitle title="Billing settings" subtitle="Applied to new invoices and payment plans" />
        {billing.length === 0 ? (
          <EmptyState icon="fa-gear" title="No billing settings found" />
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {billing.map((setting) => (
              <li key={setting.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-[0.8125rem] text-ink">{setting.label ?? setting.key}</span>
                  <span className="block font-mono text-[0.6875rem] text-faint">{setting.key}</span>
                </span>
                <span className="tnum flex-none text-[0.8125rem] font-semibold text-ink">{formatValue(setting)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle title="General" />
        <ul className="divide-y divide-line rounded-xl border border-line">
          {general.map((setting) => (
            <li key={setting.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <span className="min-w-0">
                <span className="block truncate text-[0.8125rem] text-ink">{setting.label ?? setting.key}</span>
                <span className="block font-mono text-[0.6875rem] text-faint">{setting.key}</span>
              </span>
              <span className="tnum flex-none text-[0.8125rem] font-semibold text-ink">{formatValue(setting)}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2.5">
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <i className="fas fa-lock mt-0.5 text-faint" />
          Shown read-only. These are edited under Settings, where the change is permission-checked and recorded with its
          before and after.
        </p>
        <Button size="sm" variant="outline" icon="fa-gear" href="/admin/settings">
          Open Settings
        </Button>
      </div>
    </div>
  );
}

function formatValue(setting) {
  if (setting.valueType === "BOOLEAN") {
    return <Badge tone={setting.value === "true" ? "ok" : "slate"}>{setting.value === "true" ? "on" : "off"}</Badge>;
  }
  if (setting.valueType === "JSON") {
    try {
      const parsed = JSON.parse(setting.value);
      return Array.isArray(parsed) ? parsed.join(", ") : setting.value;
    } catch {
      return setting.value;
    }
  }
  return setting.value;
}
