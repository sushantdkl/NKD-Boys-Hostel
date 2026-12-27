import React from "react";
import { can } from "@/lib/server/auth";
import { Card, EmptyState } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/lib/db";
import { listComplaints } from "@/lib/server/operations/service";
import ComplaintsPanel from "@/components/admin/operations/ComplaintsPanel";

export const metadata = { title: "Notices & Complaints" };

export default async function NoticesPage({ searchParams }) {
  if (!(await can(["complaints.complaint.view", "notices.notice.view"]))) {
    return <ModulePage href="/admin/notices" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/notices", params?.tab, "complaints");

  return (
    <ModulePage
      href="/admin/notices"
      subtitle="A complaint moves along a defined path — it cannot be marked resolved without recording how."
      active={active}
    >
      {active === "complaints" && <ComplaintsTab />}
      {active === "notices" && <NoticesTab />}
      {active === "visitors" && <VisitorsTab />}
    </ModulePage>
  );
}

async function ComplaintsTab() {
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
        icon="fa-bullhorn"
        title="The notice board arrives with Settings"
        hint="Publishing notices needs the audience rules and expiry handling that belong with the rest of the property configuration. The Notice model and its attachments are already in the schema, so nothing is lost by building the screen alongside them."
      />
    </Card>
  );
}

function VisitorsTab() {
  return (
    <Card>
      <EmptyState
        icon="fa-address-book"
        title="Visitor log is not switched on"
        hint="The Visitor model is in the schema with identification and check-in/out times. The gate screen it needs is a front-desk workflow rather than an admin one, so it is deliberately left until the kiosk surface exists."
      />
    </Card>
  );
}
