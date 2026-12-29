import React from "react";
import { inquiryQueue } from "@/server/inquiries/service";
import InquiriesPanel from "@/components/admin/residents/InquiriesPanel";
import { can, requirePermission, sessionHas } from "@/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import {
  getResidentSummary,
  listAdmissions,
  listKycDocuments,
  listMealPlans,
  listResidents,
} from "@/server/residents/queries";
import { db } from "@/server/db";
import { getAssignableBeds } from "@/server/rooms/queries";
import {
  getAttendanceBoard,
  summarizeAttendance,
  getLiveFeed,
  listLeaveRequests,
} from "@/server/attendance/queries";
import ResidentsPanel from "@/components/admin/residents/ResidentsPanel";
import AdmissionsPanel from "@/components/admin/residents/AdmissionsPanel";
import KycPanel from "@/components/admin/residents/KycPanel";
import AttendancePanel from "@/components/admin/residents/AttendancePanel";

export const metadata = { title: "Residents & Guests" };

export default async function ResidentsPage({ searchParams }) {
  if (!(await can("residents.resident.view"))) {
    return <ModulePage href="/admin/residents" denied />;
  }

  const params = await searchParams;
  const active = resolveTab("/admin/residents", params?.tab, "residents");

  return (
    <ModulePage
      href="/admin/residents"
      subtitle="Manage stays, admissions, attendance and identity checks."
      active={active}
    >
      {active === "residents" && <ResidentsTab type="LONG_STAY" />}
      {active === "guests" && <ResidentsTab type="SHORT_STAY_GUEST" />}
      {active === "inquiries" && <InquiriesTab />}
      {active === "admissions" && <AdmissionsTab />}
      {active === "kyc" && <KycTab />}
      {active === "attendance" && <AttendanceTab />}
    </ModulePage>
  );
}

async function ResidentsTab({ type }) {
  const session = await requirePermission("residents.resident.view");
  const canAdmit = sessionHas(session, "residents.resident.create") && sessionHas(session, "rooms.bed.assign");
  const billing = sessionHas(session, "billing.invoice.view");
  const [summary, residents, beds, mealPlans, hostels] = await Promise.all([
    getResidentSummary(),
    listResidents({ type, includeFormer: true }),
    canAdmit ? getAssignableBeds({ hostelId: session.user.hostelId }) : [],
    canAdmit ? listMealPlans() : [],
    db.hostel.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true } }),
  ]);

  return (
    <ResidentsPanel
      residents={residents.map(row => ({
        id: row.id, fullName: row.fullName, code: row.code, phone: row.phone,
        roomNumber: row.roomNumber, bedLabel: row.bedLabel, institutionName: row.institutionName,
        status: row.status, admissionDate: row.admissionDate,
        ...(billing ? { monthlyRent: row.monthlyRent, outstanding: row.outstanding } : {}),
      }))}
      canAdmit={canAdmit}
      billing={billing}
      summary={summary}
      beds={beds}
      mealPlans={mealPlans}
      hostels={hostels}
      kind={type}
    />
  );
}

async function AdmissionsTab() {
  await requirePermission("residents.resident.create");
  const admissions = await listAdmissions();
  return <AdmissionsPanel admissions={admissions} />;
}

async function KycTab() {
  await requirePermission("residents.document.view");
  const documents = await listKycDocuments();
  return <KycPanel documents={documents} />;
}

async function AttendanceTab() {
  const session = await requirePermission("attendance.event.view");
  const [board, feed, leaves] = await Promise.all([
    getAttendanceBoard({}),
    getLiveFeed({ limit: 40 }),
    sessionHas(session, "attendance.leave.view") ? listLeaveRequests({}) : [],
  ]);

  /* The leave form only offers people who are actually in house. */
  const residents = board.map((r) => ({ id: r.id, code: r.code, fullName: r.fullName }));

  return (
    <AttendancePanel
      board={board}
      summary={summarizeAttendance(board)}
      feed={feed}
      leaves={leaves}
      residents={residents}
    />
  );
}

async function InquiriesTab() {
  const session = await requirePermission("residents.resident.create");
  const { hostelId, organizationId, id } = session.user;
  const canAssign = sessionHas(session, "rooms.bed.assign");
  const [queue, hostel, owners, categories, beds, mealPlans] = await Promise.all([
    inquiryQueue(session),
    db.hostel.findUniqueOrThrow({ where: { id: hostelId, organizationId }, select: { id: true, name: true } }),
    db.user.findMany({ where: { organizationId, status: "ACTIVE" }, select: { id: true, fullName: true }, orderBy: { fullName: "asc" } }),
    db.roomType.findMany({ where: { hostelId, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    canAssign ? getAssignableBeds({ hostelId }) : [],
    canAssign ? listMealPlans() : [],
  ]);
  return <InquiriesPanel initial={queue} hostel={hostel} ownerId={id} owners={owners} categories={categories}
    canAssign={canAssign} beds={beds} mealPlans={mealPlans} />;
}
