import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { getOrganizationProfile, listSettings } from "@/lib/server/admin/service";
import SettingsPanel from "@/components/admin/settings/SettingsPanel";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  if (!(await can("settings.setting.view"))) {
    return <ModulePage href="/admin/settings" denied />;
  }

  const [settings, organization] = await Promise.all([listSettings(), getOrganizationProfile()]);

  return (
    <ModulePage
      href="/admin/settings"
      subtitle="The values billing, admissions and operations read at runtime. Every change is recorded with its before and after."
    >
      <SettingsPanel settings={settings} organization={organization} />
    </ModulePage>
  );
}
