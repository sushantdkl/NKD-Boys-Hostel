import React from "react";
import VisitorDesk from "@/components/admin/operations/VisitorDesk";
import { openVisits } from "@/server/visitors/service";
import { can, requirePermission, sessionHas } from "@/server/auth";
import { Card, EmptyState } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/server/db";
import { listComplaints } from "@/server/operations/service";
import ComplaintsPanel from "@/components/admin/operations/ComplaintsPanel";

export const metadata = { title: "Notices & Complaints" };

export default async function NoticesPage({ searchParams }) {
  if (!(await can(["complaints.complaint.view", "notices.notice.view", "notices.visitor.view"]))) {
    return <ModulePage href="/admin/notices" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/notices", params?.tab, await can("complaints.complaint.view") ? "complaints" : "visitors");

  return (
    <ModulePage
      href="/admin/notices"
      subtitle={active === "visitors" ? "Record entry and return passes when visitors leave." : "Assign complaints and record how each issue was resolved."}
      active={active}
    >
      {active === "complaints" && <ComplaintsTab />}
      {active === "notices" && <NoticesTab />}
      {active === "visitors" && <VisitorsTab page={params?.page} />}
    </ModulePage>
  );
}

async function ComplaintsTab() {
  await requirePermission("complaints.complaint.view");
  const [complaints, residents, rooms, staff, hostel] = await Promise.all([
    listComplaints({}),
    db.resident.findMany({
      where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
      orderBy: { fullName: "asc" },
      select: { id: true, code: true, fullName: true },
    }),
    db.room.findMany({
      where: { archivedAt: null },
      orderBy: { number: "asc" },
      select: { id: true, number: true },
    }),
    db.staff.findMany({
      where: { status: "ACTIVE" },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, designation: true },
    }),
    db.hostel.findFirst({ select: { id: true } }),
  ]);

  return (
    <ComplaintsPanel
      complaints={complaints}
      residents={residents}
      rooms={rooms}
      staff={staff}
      hostelId={hostel?.id ?? null}
    />
  );
}

function NoticesTab() {
  return (
    <Card>
      <EmptyState
        icon="glyph-Megaphone"
        title="The notice board arrives with Settings"
        hint="Publishing notices needs the audience rules and expiry handling that belong with the rest of the property configuration. The Notice model and its attachments are already in the schema, so nothing is lost by building the screen alongside them."
      />
    </Card>
  );
}

async function VisitorsTab({ page }) {
  const session = await requirePermission("notices.visitor.view");
  const visits = await openVisits(session, page);
  const format = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kathmandu" });
  return <VisitorDesk {...visits} rows={visits.rows.map(({ entered, ...row }) => ({ ...row, time: format.format(entered) }))}
    manage={sessionHas(session, "notices.visitor.manage")} />;
}
