import React from "react";
import { can, requireSession, sessionHas } from "@/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { formatZoned } from "@/lib/zoned-time";
import { getOrganizationProfile } from "@/server/admin/service";
import { lookupInstant, hostelTimeZone, listSettings, settingsAsOf, settingsHistory } from "@/server/settings/service";
import SettingsPanel from "@/components/admin/settings/SettingsPanel";
import SettingsHistory from "@/components/admin/settings/SettingsHistory";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }) {
  if (!(await can("settings.setting.view"))) {
    return <ModulePage href="/admin/settings" denied />;
  }
  const params = await searchParams;
  const active = resolveTab("/admin/settings", params?.tab, "configuration");

  return (
    <ModulePage
      href="/admin/settings"
      subtitle="Configure the property, admissions and billing rules."
      active={active}
    >
      {active === "history" ? <HistoryTab at={typeof params?.at === "string" ? params.at : ""} /> : <ConfigurationTab />}
    </ModulePage>
  );
}

async function ConfigurationTab() {
  const [settings, organization] = await Promise.all([listSettings(), getOrganizationProfile()]);
  return <SettingsPanel settings={settings} organization={organization} />;
}

async function HistoryTab({ at }) {
  const session = await requireSession();
  const timeZone = await hostelTimeZone(session.user.organizationId);
  let entries = [];
  let error = null;
  if (at) {
    let instant = null;
    try {
      instant = await lookupInstant(at, session.user.organizationId);
    } catch (failure) {
      if (failure?.name !== "ZodError" && failure?.code !== "VALIDATION") throw failure;
      error = "Enter a valid date and time.";
    }
    if (instant) entries = (await settingsAsOf(instant, session)).map(row => ({ ...row, id: row.key }));
  } else {
    entries = (await settingsHistory(session)).map(({ newValue, ...row }) => ({ ...row, id: row.version, value: newValue }));
  }
  return (
    <SettingsHistory
      key={at}
      at={at}
      timeZone={timeZone}
      error={error}
      canExport={sessionHas(session, "users.audit.view")}
      entries={entries.map(({ effectiveAt, ...row }) => ({ ...row, when: formatZoned(effectiveAt, timeZone) }))}
    />
  );
}
