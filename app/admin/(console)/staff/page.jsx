import React from "react";
import { can } from "@/lib/server/auth";
import { NoAccess } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/lib/db";
import {
  listPayroll,
  listShifts,
  listStaff,
  listStaffAttendance,
  listStaffLeave,
} from "@/lib/server/admin/service";
import StaffPanel from "@/components/admin/staff/StaffPanel";
import SchedulesPanel from "@/components/admin/staff/SchedulesPanel";
import PayrollPanel from "@/components/admin/staff/PayrollPanel";
import StaffAttendancePanel from "@/components/admin/staff/StaffAttendancePanel";

export const metadata = { title: "Staff Management" };

export default async function StaffPage({ searchParams }) {
  if (!(await can("staff.record.view"))) {
    return <ModulePage href="/admin/staff" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/staff", params?.tab, "records");

  return (
    <ModulePage
      href="/admin/staff"
      subtitle="People, rotas, attendance and pay. A staff member who leaves keeps their record — only their access ends."
      active={active}
    >
      {active === "records" && <RecordsTab />}
      {active === "schedules" && <SchedulesTab />}
      {active === "payroll" && <PayrollTab />}
      {active === "attendance" && <AttendanceTab />}
    </ModulePage>
  );
}

async function RecordsTab() {
  const [staff, hostels] = await Promise.all([
    listStaff(),
    db.hostel.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
  ]);
  return <StaffPanel staff={staff} hostels={hostels} />;
}

async function SchedulesTab() {
  const [shifts, staff] = await Promise.all([listShifts(), listStaff()]);
  return <SchedulesPanel shifts={shifts} staff={staff} />;
}

async function PayrollTab() {
  if (!(await can("staff.payroll.view"))) {
    return <NoAccess module="Payroll" permission="staff.payroll.view" />;
  }
  const [payrolls, staff, canApprove] = await Promise.all([
    listPayroll(),
    listStaff(),
    can("staff.payroll.approve"),
  ]);
  return <PayrollPanel payrolls={payrolls} staff={staff} canApprove={canApprove} />;
}

async function AttendanceTab() {
  const [attendance, leaves, staff] = await Promise.all([
    listStaffAttendance({}),
    listStaffLeave(),
    listStaff(),
  ]);
  return <StaffAttendancePanel attendance={attendance} leaves={leaves} staff={staff} />;
}
