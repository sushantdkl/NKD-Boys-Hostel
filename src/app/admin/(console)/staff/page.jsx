import React from "react";
import { can } from "@/server/auth";
import { NoAccess } from "@/components/admin/ui";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import { db } from "@/server/db";
import {
  listPayroll,
  listShifts,
  listStaff,
  listStaffAttendance,
  listStaffLeave,
} from "@/server/admin/service";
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
    <ModulePage href="/admin/staff" subtitle="Manage staff records, shifts, payroll and leave." active={active}>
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

function staffOptions() {
  return db.staff.findMany({
    orderBy: { fullName: "asc" },
    select: { id: true, status: true, fullName: true, designation: true },
  });
}

async function SchedulesTab() {
  const [shifts, staff] = await Promise.all([listShifts(), staffOptions()]);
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
  return (
    <PayrollPanel
      payrolls={payrolls}
      staff={staff.map(({ id, status, fullName, monthlySalary }) => ({ id, status, fullName, monthlySalary }))}
      canApprove={canApprove}
    />
  );
}

async function AttendanceTab() {
  const [attendance, leaves, staff] = await Promise.all([
    listStaffAttendance({}),
    listStaffLeave(),
    staffOptions(),
  ]);
  return <StaffAttendancePanel attendance={attendance} leaves={leaves} staff={staff} />;
}
