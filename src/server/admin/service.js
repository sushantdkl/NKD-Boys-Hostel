import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { conflict, notFound, ruleViolation } from "@/server/result";
import { add, subtract, sum, ZERO } from "@/server/money";

/* ==========================================================================
   STAFF, USERS, ROLES & SETTINGS

   The rules that matter here are about not locking yourself out and not
   quietly losing an audit trail:

     * a super admin cannot be demoted or deactivated if they are the last one
     * changing a role's permissions is recorded as a permission change
     * resetting a password revokes that user's sessions and forces a change
     * staff are never deleted; they resign or are terminated
   ========================================================================== */

/* --------------------------------------------------------------------------
   Staff
   -------------------------------------------------------------------------- */

export async function listStaff({ status } = {}) {
  const staff = await db.staff.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    include: {
      user: { select: { id: true, email: true, status: true } },
      shifts: { orderBy: { effectiveFrom: "desc" }, take: 1 },
      _count: { select: { leaves: true, payrolls: true, complaints: true, maintenance: true } },
    },
  });

  return staff.map((s) => ({
    id: s.id,
    code: s.code,
    fullName: s.fullName,
    designation: s.designation,
    department: s.department,
    status: s.status,
    phone: s.phone,
    email: s.email,
    joinedOn: s.joinedOn,
    resignedOn: s.resignedOn,
    monthlySalary: String(s.monthlySalary),
    panNo: s.panNo,
    bankName: s.bankName,
    hasLogin: Boolean(s.user),
    userEmail: s.user?.email ?? null,
    currentShift: s.shifts[0]
      ? { name: s.shifts[0].name, startsAt: s.shifts[0].startsAt, endsAt: s.shifts[0].endsAt, weekdays: s.shifts[0].weekdays }
      : null,
    leaveCount: s._count.leaves,
    payrollCount: s._count.payrolls,
    assignedWork: s._count.complaints + s._count.maintenance,
  }));
}

export async function createStaff(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const code = await nextNumber(tx, { organizationId, key: SequenceKey.STAFF });

    const staff = await tx.staff.create({
      data: {
        code,
        hostelId: input.hostelId,
        fullName: input.fullName,
        designation: input.designation,
        department: input.department ?? null,
        status: "ACTIVE",
        gender: input.gender ?? null,
        dateOfBirth: input.dateOfBirth ?? null,
        phone: input.phone,
        email: input.email ?? null,
        identificationType: input.identificationType ?? null,
        identificationNumber: input.identificationNumber ?? null,
        province: input.province ?? null,
        district: input.district ?? null,
        municipality: input.municipality ?? null,
        ward: input.ward ?? null,
        tole: input.tole ?? null,
        joinedOn: input.joinedOn,
        monthlySalary: input.monthlySalary,
        panNo: input.panNo ?? null,
        bankName: input.bankName ?? null,
        bankAccountNo: input.bankAccountNo ?? null,
        emergencyContactName: input.emergencyContactName ?? null,
        emergencyContactPhone: input.emergencyContactPhone ?? null,
        notes: input.notes ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Staff",
      entityId: staff.id,
      summary: `Added staff ${staff.fullName} (${code}) as ${input.designation}`,
    });

    return staff;
  });
}

export async function setStaffStatus(input, session) {
  return db.transaction(async (tx) => {
    const staff = await tx.staff.findUnique({
      where: { id: input.staffId },
      include: {
        complaints: { where: { status: { notIn: ["RESOLVED", "CLOSED", "CANCELLED"] } }, select: { id: true } },
        maintenance: { where: { status: { notIn: ["COMPLETED", "CANCELLED"] } }, select: { id: true } },
      },
    });
    if (!staff) throw notFound("Staff");

    const leaving = ["RESIGNED", "TERMINATED"].includes(input.status);
    const openWork = staff.complaints.length + staff.maintenance.length;

    if (leaving && openWork > 0) {
      throw ruleViolation(
        `${staff.fullName} still has ${openWork} open job${openWork === 1 ? "" : "s"} assigned. Reassign them first.`
      );
    }

    const updated = await tx.staff.update({
      where: { id: staff.id },
      data: {
        status: input.status,
        resignedOn: leaving ? (input.resignedOn ?? new Date()) : null,
        notes: input.reason ? `${staff.notes ?? ""}\n${input.reason}`.trim() : staff.notes,
      },
    });

    /* Somebody who has left should not still be able to sign in. */
    if (leaving && staff.userId) {
      await tx.user.update({ where: { id: staff.userId }, data: { status: "INACTIVE" } });
      await tx.session.updateMany({
        where: { userId: staff.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: "Staff member left" },
      });
    }

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "Staff",
      entityId: staff.id,
      summary: `${staff.fullName} marked ${input.status.toLowerCase().replace(/_/g, " ")}`,
      before: { status: staff.status },
      after: { status: updated.status },
      metadata: { reason: input.reason ?? null, loginDisabled: Boolean(leaving && staff.userId) },
    });

    return updated;
  });
}

export async function createShift(input, session) {
  return db.transaction(async (tx) => {
    const staff = await tx.staff.findUnique({ where: { id: input.staffId }, select: { fullName: true } });
    if (!staff) throw notFound("Staff");

    const shift = await tx.staffShift.create({
      data: {
        staffId: input.staffId,
        name: input.name,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        weekdays: input.weekdays,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        notes: input.notes ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "StaffShift",
      entityId: shift.id,
      summary: `${staff.fullName} put on the ${input.name} shift (${input.startsAt}-${input.endsAt})`,
    });

    return shift;
  });
}

export async function recordStaffAttendance(input, session) {
  return db.transaction(async (tx) => {
    const staff = await tx.staff.findUnique({ where: { id: input.staffId }, select: { fullName: true } });
    if (!staff) throw notFound("Staff");

    const row = await tx.staffAttendance.upsert({
      where: { staffId_date: { staffId: input.staffId, date: input.date } },
      update: { status: input.status, minutesWorked: input.minutesWorked ?? null, remarks: input.remarks ?? null },
      create: {
        staffId: input.staffId,
        date: input.date,
        status: input.status,
        minutesWorked: input.minutesWorked ?? null,
        remarks: input.remarks ?? null,
        recordedById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "StaffAttendance",
      entityId: row.id,
      summary: `${staff.fullName} marked ${input.status.toLowerCase().replace(/_/g, " ")} on ${input.date
        .toISOString()
        .slice(0, 10)}`,
    });

    return row;
  });
}

export async function requestStaffLeave(input, session) {
  return db.transaction(async (tx) => {
    const staff = await tx.staff.findUnique({ where: { id: input.staffId }, select: { fullName: true } });
    if (!staff) throw notFound("Staff");

    const days = Math.round((new Date(input.toDate) - new Date(input.fromDate)) / 86400000) + 1;

    const leave = await tx.staffLeave.create({
      data: {
        staffId: input.staffId,
        status: "REQUESTED",
        leaveType: input.leaveType,
        reason: input.reason,
        fromDate: input.fromDate,
        toDate: input.toDate,
        days: String(days),
        isPaid: input.isPaid,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "StaffLeave",
      entityId: leave.id,
      summary: `${staff.fullName} requested ${days} day(s) of ${input.leaveType}`,
    });

    return leave;
  });
}

export async function decideStaffLeave(input, session) {
  return db.transaction(async (tx) => {
    const leave = await tx.staffLeave.findUnique({
      where: { id: input.staffLeaveId },
      include: { staff: { select: { id: true, fullName: true } } },
    });
    if (!leave) throw notFound("Leave request");
    if (leave.status !== "REQUESTED") {
      throw ruleViolation(`That request has already been ${leave.status.toLowerCase()}.`);
    }

    const approved = input.decision === "APPROVED";
    const updated = await tx.staffLeave.update({
      where: { id: leave.id },
      data: {
        status: approved ? "APPROVED" : "REJECTED",
        decidedAt: new Date(),
        decidedById: session.user.id,
        decisionRemarks: input.decisionRemarks ?? null,
      },
    });

    if (approved) {
      await tx.staff.update({ where: { id: leave.staffId }, data: { status: "ON_LEAVE" } });
    }

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "StaffLeave",
      entityId: leave.id,
      summary: `${approved ? "Approved" : "Rejected"} ${leave.staff.fullName}'s ${leave.leaveType} leave`,
    });

    return updated;
  });
}

export async function listStaffLeave() {
  const leaves = await db.staffLeave.findMany({
    orderBy: [{ status: "asc" }, { fromDate: "desc" }],
    include: { staff: { select: { id: true, code: true, fullName: true, designation: true } }, decidedBy: { select: { fullName: true } } },
  });

  return leaves.map((l) => ({
    id: l.id,
    status: l.status,
    leaveType: l.leaveType,
    reason: l.reason,
    fromDate: l.fromDate,
    toDate: l.toDate,
    days: String(l.days),
    isPaid: l.isPaid,
    decisionRemarks: l.decisionRemarks,
    staffId: l.staff.id,
    staffCode: l.staff.code,
    staffName: l.staff.fullName,
    designation: l.staff.designation,
    decidedByName: l.decidedBy?.fullName ?? null,
  }));
}

/* --------------------------------------------------------------------------
   Payroll
   -------------------------------------------------------------------------- */

export async function listPayroll() {
  const payrolls = await db.payroll.findMany({
    orderBy: [{ periodStart: "desc" }],
    include: { staff: { select: { id: true, code: true, fullName: true, designation: true } }, approvedBy: { select: { fullName: true } } },
  });

  return payrolls.map((p) => ({
    id: p.id,
    code: p.code,
    status: p.status,
    periodStart: p.periodStart,
    periodEnd: p.periodEnd,
    basicSalary: String(p.basicSalary),
    allowances: String(p.allowances),
    overtime: String(p.overtime),
    deductions: String(p.deductions),
    ssfDeduction: String(p.ssfDeduction),
    taxDeduction: String(p.taxDeduction),
    netPay: String(p.netPay),
    paidAt: p.paidAt,
    paymentMode: p.paymentMode,
    staffId: p.staff.id,
    staffCode: p.staff.code,
    staffName: p.staff.fullName,
    designation: p.staff.designation,
    approvedByName: p.approvedBy?.fullName ?? null,
  }));
}

export async function preparePayroll(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const staff = await tx.staff.findUnique({ where: { id: input.staffId } });
    if (!staff) throw notFound("Staff");

    const existing = await tx.payroll.findFirst({
      where: { staffId: staff.id, periodStart: input.periodStart, periodEnd: input.periodEnd },
      select: { code: true },
    });
    if (existing) throw conflict(`Payroll ${existing.code} already covers that period for ${staff.fullName}.`);

    const basic = String(staff.monthlySalary);
    const gross = add(add(basic, input.allowances), input.overtime);
    const totalDeductions = add(add(input.deductions, input.ssfDeduction), input.taxDeduction);
    const netPay = subtract(gross, totalDeductions);

    /* Attendance in the period, so the operator can see what they are paying for. */
    const attendance = await tx.staffAttendance.findMany({
      where: { staffId: staff.id, date: { gte: input.periodStart, lte: input.periodEnd } },
      select: { status: true },
    });
    const count = (...statuses) => attendance.filter((a) => statuses.includes(a.status)).length;

    const code = await nextNumber(tx, { organizationId, key: SequenceKey.PAYROLL });

    const payroll = await tx.payroll.create({
      data: {
        code,
        staffId: staff.id,
        status: "DRAFT",
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        basicSalary: basic,
        allowances: input.allowances,
        overtime: input.overtime,
        deductions: input.deductions,
        ssfDeduction: input.ssfDeduction,
        taxDeduction: input.taxDeduction,
        netPay,
        presentDays: String(count("PRESENT") + count("HALF_DAY") * 0.5),
        absentDays: String(count("ABSENT")),
        leaveDays: String(count("ON_LEAVE")),
        notes: input.notes ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Payroll",
      entityId: payroll.id,
      summary: `Prepared payroll ${code} for ${staff.fullName}: net Rs. ${netPay}`,
      metadata: { basic, gross, totalDeductions, netPay },
    });

    return payroll;
  });
}

export async function decidePayroll(input, session) {
  return db.transaction(async (tx) => {
    const payroll = await tx.payroll.findUnique({
      where: { id: input.payrollId },
      include: { staff: { select: { fullName: true } } },
    });
    if (!payroll) throw notFound("Payroll");

    if (input.decision === "APPROVED" && payroll.status !== "DRAFT") {
      throw ruleViolation(`Payroll ${payroll.code} is already ${payroll.status.toLowerCase()}.`);
    }
    if (input.decision === "PAID" && payroll.status !== "APPROVED") {
      throw ruleViolation(`Payroll ${payroll.code} must be approved before it can be paid.`);
    }
    if (payroll.status === "PAID") throw ruleViolation(`Payroll ${payroll.code} has already been paid.`);

    const updated = await tx.payroll.update({
      where: { id: payroll.id },
      data: {
        status: input.decision,
        ...(input.decision === "APPROVED" ? { approvedAt: new Date(), approvedById: session.user.id } : {}),
        ...(input.decision === "PAID"
          ? { paidAt: new Date(), paymentMode: input.paymentMode ?? "BANK", referenceNo: input.referenceNo ?? null }
          : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: input.decision === "PAID" ? "PAYMENT" : "UPDATE",
      entity: "Payroll",
      entityId: payroll.id,
      summary: `Payroll ${payroll.code} for ${payroll.staff.fullName} ${input.decision.toLowerCase()} (Rs. ${String(
        payroll.netPay
      )})`,
    });

    return updated;
  });
}

/* --------------------------------------------------------------------------
   Users, roles and sessions
   -------------------------------------------------------------------------- */

export {
  createRole, createUser, listAuditLog, listRolesWithPermissions, listSessions, listUsers,
  resetUserPassword, revokeSession, setRolePermissions, updateUser,
} from "@/server/identity/accounts";
export { listSettings, updateSettings } from "@/server/settings/service";

export async function updateOrganization(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const before = await tx.organization.findUniqueOrThrow({ where: { id: organizationId } });

    const after = await tx.organization.update({
      where: { id: organizationId },
      data: {
        name: input.name,
        legalName: input.legalName ?? null,
        panNo: input.panNo ?? null,
        vatNo: input.vatNo ?? null,
        regNo: input.regNo ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        province: input.province ?? null,
        district: input.district ?? null,
        municipality: input.municipality ?? null,
        ward: input.ward ?? null,
        tole: input.tole ?? null,
        vatRate: input.vatRate,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "SETTINGS_CHANGE",
      entity: "Organization",
      entityId: organizationId,
      summary: `Updated the organisation profile`,
      before: { name: before.name, panNo: before.panNo, vatRate: before.vatRate },
      after: { name: after.name, panNo: after.panNo, vatRate: after.vatRate },
    });

    return after;
  });
}

export async function getStaffSummary() {
  const [byStatus, leaves, payroll] = await Promise.all([
    db.staff.groupBy({ by: ["status"], _count: true }),
    db.staffLeave.count({ where: { status: "REQUESTED" } }),
    db.payroll.findMany({ where: { status: { in: ["DRAFT", "APPROVED"] } }, select: { netPay: true } }),
  ]);

  const count = (status) => byStatus.find((r) => r.status === status)?._count ?? 0;

  return {
    total: byStatus.reduce((t, r) => t + r._count, 0),
    active: count("ACTIVE"),
    onLeave: count("ON_LEAVE"),
    left: count("RESIGNED") + count("TERMINATED"),
    pendingLeave: leaves,
    pendingPayroll: payroll.length ? sum(payroll.map((p) => String(p.netPay))) : ZERO,
  };
}

/* --------------------------------------------------------------------------
   Reads used by the staff screens
   -------------------------------------------------------------------------- */

export async function listShifts() {
  const shifts = await db.staffShift.findMany({
    orderBy: [{ effectiveFrom: "desc" }],
    include: { staff: { select: { id: true, code: true, fullName: true, designation: true, status: true } } },
  });

  return shifts.map((s) => ({
    id: s.id,
    name: s.name,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    weekdays: s.weekdays,
    effectiveFrom: s.effectiveFrom,
    effectiveTo: s.effectiveTo,
    notes: s.notes,
    staffId: s.staff.id,
    staffCode: s.staff.code,
    staffName: s.staff.fullName,
    designation: s.staff.designation,
    staffStatus: s.staff.status,
  }));
}

export async function listStaffAttendance({ from, to } = {}) {
  const end = to ?? new Date();
  const start = from ?? new Date(end.getTime() - 29 * 86400000);

  const rows = await db.staffAttendance.findMany({
    where: { date: { gte: start, lte: end } },
    orderBy: [{ date: "desc" }],
    include: { staff: { select: { id: true, code: true, fullName: true, designation: true } } },
  });

  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    status: r.status,
    minutesWorked: r.minutesWorked,
    remarks: r.remarks,
    staffId: r.staff.id,
    staffCode: r.staff.code,
    staffName: r.staff.fullName,
    designation: r.staff.designation,
  }));
}

export async function getOrganizationProfile() {
  const organization = await db.organization.findFirstOrThrow({
    orderBy: { createdAt: "asc" },
    include: { hostels: { select: { id: true, name: true, code: true }, orderBy: { name: "asc" } } },
  });

  return {
    id: organization.id,
    name: organization.name,
    legalName: organization.legalName,
    panNo: organization.panNo,
    vatNo: organization.vatNo,
    regNo: organization.regNo,
    email: organization.email,
    phone: organization.phone,
    province: organization.province,
    district: organization.district,
    municipality: organization.municipality,
    ward: organization.ward,
    tole: organization.tole,
    currency: organization.currency,
    vatRate: String(organization.vatRate),
    hostels: organization.hostels,
  };
}
