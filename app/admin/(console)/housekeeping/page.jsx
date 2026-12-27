import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/lib/db";
import {
  getHousekeepingSummary,
  listHousekeeping,
  listMaintenance,
} from "@/lib/server/operations/service";
import HousekeepingPanel from "@/components/admin/operations/HousekeepingPanel";
import MaintenancePanel from "@/components/admin/operations/MaintenancePanel";
import DailyReportPanel from "@/components/admin/operations/DailyReportPanel";

export const metadata = { title: "Housekeeping" };

export default async function HousekeepingPage({ searchParams }) {
  if (!(await can("housekeeping.task.view"))) {
    return <ModulePage href="/admin/housekeeping" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/housekeeping", params?.tab, "tasks");

  return (
    <ModulePage
      href="/admin/housekeeping"
      subtitle="Completing a clean is what returns a bed to the map, so the two never disagree about what is ready to let."
      active={active}
    >
      {active === "tasks" && <TasksTab />}
      {active === "maintenance" && <MaintenanceTab />}
      {active === "report" && <ReportTab />}
    </ModulePage>
  );
}

async function staffAndRooms() {
  const [staff, rooms, hostel] = await Promise.all([
    db.staff.findMany({
      where: { status: "ACTIVE" },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, designation: true },
    }),
    db.room.findMany({
      where: { archivedAt: null, status: "ACTIVE" },
      orderBy: { number: "asc" },
      select: { id: true, number: true, beds: { where: { archivedAt: null }, select: { id: true, label: true } } },
    }),
    db.hostel.findFirst({ select: { id: true } }),
  ]);
  return { staff, rooms, hostelId: hostel?.id ?? null };
}

async function TasksTab() {
  const [tasks, summary, options] = await Promise.all([
    listHousekeeping({ date: new Date() }),
    getHousekeepingSummary({}),
    staffAndRooms(),
  ]);
  return <HousekeepingPanel tasks={tasks} summary={summary} {...options} />;
}

async function MaintenanceTab() {
  const [requests, options] = await Promise.all([listMaintenance({}), staffAndRooms()]);
  return <MaintenancePanel requests={requests} staff={options.staff} rooms={options.rooms} />;
}

async function ReportTab() {
  const [tasks, summary, maintenance] = await Promise.all([
    listHousekeeping({ date: new Date() }),
    getHousekeepingSummary({}),
    listMaintenance({}),
  ]);
  return <DailyReportPanel tasks={tasks} summary={summary} maintenance={maintenance} />;
}
