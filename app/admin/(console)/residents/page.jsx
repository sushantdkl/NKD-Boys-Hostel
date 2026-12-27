import React from "react";
import { can } from "@/lib/server/auth";
import ModulePage from "@/components/admin/ModulePage";
import { resolveTab } from "@/lib/nav";
import {
  getResidentSummary,
  listAdmissions,
  listKycDocuments,
  listMealPlans,
  listResidents,
} from "@/lib/server/residents/queries";
import { getAssignableBeds, getPropertyOptions } from "@/lib/server/rooms/queries";
import {
  getAttendanceBoard,
  getAttendanceSummary,
  getLiveFeed,
  listLeaveRequests,
} from "@/lib/server/attendance/queries";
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

  const summary = await getResidentSummary();

  return (
    <ModulePage
      href="/admin/residents"
      subtitle="Residents are never deleted. Leaving closes their stay and frees the bed, keeping every record intact."
      active={active}
    >
      {active === "residents" && <ResidentsTab type="LONG_STAY" summary={summary} />}
      {active === "guests" && <ResidentsTab type="SHORT_STAY_GUEST" summary={summary} />}
      {active === "admissions" && <AdmissionsTab />}
      {active === "kyc" && <KycTab />}
      {active === "attendance" && <AttendanceTab />}
    </ModulePage>
  );
}

async function ResidentsTab({ type, summary }) {
  const [residents, beds, mealPlans, options] = await Promise.all([
    listResidents({ type, includeFormer: true }),
    getAssignableBeds(),
    listMealPlans(),
    getPropertyOptions(),
  ]);

  return (
    <ResidentsPanel
      residents={residents}
      summary={summary}
      beds={beds}
      mealPlans={mealPlans}
      hostels={options.hostels}
      kind={type}
    />
  );
}

async function AdmissionsTab() {
  const admissions = await listAdmissions();
  return <AdmissionsPanel admissions={admissions} />;
}

async function KycTab() {
  const documents = await listKycDocuments();
  return <KycPanel documents={documents} />;
}

async function AttendanceTab() {
  const [board, summary, feed, leaves] = await Promise.all([
    getAttendanceBoard({}),
    getAttendanceSummary({}),
    getLiveFeed({ limit: 40 }),
    listLeaveRequests({}),
  ]);

  /* The leave form only offers people who are actually in house. */
  const residents = board.map((r) => ({ id: r.id, code: r.code, fullName: r.fullName }));

  return <AttendancePanel board={board} summary={summary} feed={feed} leaves={leaves} residents={residents} />;
}
