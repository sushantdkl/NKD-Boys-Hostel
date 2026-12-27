import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { REPORTS, runReport } from "@/lib/server/reports/service";
import ReportsPanel from "@/components/admin/reports/ReportsPanel";

export const metadata = { title: "Reports & Analytics" };

/* Each tab is a slice of the same report catalogue, so the sidebar's three
   entries lead somewhere meaningful without splitting the implementation. */
const TAB_GROUPS = {
  occupancy: ["Property", "Residents"],
  revenue: ["Money"],
  staff: ["People", "Operations"],
};

export default async function ReportsPage({ searchParams }) {
  if (!(await can("reports.report.view"))) {
    return <ModulePage href="/admin/reports" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/reports", params?.tab, "occupancy");

  const groups = TAB_GROUPS[active] ?? TAB_GROUPS.occupancy;
  const reports = REPORTS.filter((r) => groups.includes(r.group));
  const first = reports[0];

  /* Run the first report on the server so the screen arrives with numbers on
     it rather than an empty frame waiting for a click. */
  const result = await runReport({ report: first.id, from: null, to: null });
  const canExport = await can("reports.report.export");

  return (
    <ModulePage
      href="/admin/reports"
      subtitle="Every figure here comes from the same queries the module screens and dashboard use — a report is a different view of the same data, never a second calculation."
      active={active}
    >
      <ReportsPanel
        key={active}
        reports={reports}
        initial={{ id: first.id, result }}
        canExport={canExport}
      />
    </ModulePage>
  );
}
