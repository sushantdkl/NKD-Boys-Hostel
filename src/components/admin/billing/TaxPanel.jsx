"use client";

import { Glyph } from "@/components/admin/Glyph";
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
        <EmptyState icon="glyph-Building" title="No organisation configured" hint="Run the seed to create the property record." />
      </Card>
    );
  }

  const billing = settings.filter((s) => s.category === "Billing");
  const general = settings.filter((s) => s.category === "General");

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle title="Tax registration" subtitle="Organization registration information" />
        <DetailList
          cols={2}
          items={[
            { label: "Legal name", value: organization.legalName ?? organization.name },
            { label: "PAN", value: organization.panNo ?? "—" },
            { label: "VAT number", value: organization.vatNo ?? "Not VAT registered" },
            { label: "Registration", value: organization.regNo ?? "—" },
            { label: "Currency", value: organization.currency },
          ]}
        />
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-muted">
          <Glyph className="glyph-Info mt-0.5 text-brand" />
          Statutory invoicing is disabled pending approval of registration, tax treatment and document format.
          Historical invoices retain their recorded amounts.
        </p>
      </Card>

      <Card>
        <SectionTitle title="Billing settings" subtitle="Applied to new invoices and payment plans" />
        {billing.length === 0 ? (
          <EmptyState icon="glyph-Settings" title="No billing settings found" />
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {billing.map((setting) => (
              <li key={setting.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-body text-ink">{setting.label ?? setting.key}</span>
                  <span className="block font-mono text-caption text-faint">{setting.key}</span>
                </span>
                <span className="tnum flex-none text-body font-semibold text-ink">{formatValue(setting)}</span>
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
                <span className="block truncate text-body text-ink">{setting.label ?? setting.key}</span>
                <span className="block font-mono text-caption text-faint">{setting.key}</span>
              </span>
              <span className="tnum flex-none text-body font-semibold text-ink">{formatValue(setting)}</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2.5">
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <Glyph className="glyph-Lock mt-0.5 text-faint" />
          Shown read-only. These are edited under Settings, where the change is permission-checked and recorded with its
          before and after.
        </p>
        <Button size="sm" variant="outline" icon="glyph-Settings" href="/admin/settings">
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
