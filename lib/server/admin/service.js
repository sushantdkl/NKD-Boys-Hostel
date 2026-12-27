import "server-only";
import { db } from "@/lib/db";
import { recordAudit } from "@/lib/server/audit";
import { nextNumber, SequenceKey } from "@/lib/server/numbering";
import { conflict, notFound, ruleViolation } from "@/lib/server/result";
import { hashPassword } from "@/lib/server/auth";
import { PERMISSION_CODES, SUPER_ADMIN_CODE } from "@/lib/server/permissions";
import { add, subtract, sum, ZERO } from "@/lib/server/money";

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

  return db.$transaction(async (tx) => {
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
  return db.$transaction(async (tx) => {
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
  return db.$transaction(async (tx) => {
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
  return db.$transaction(async (tx) => {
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
  return db.$transaction(async (tx) => {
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
  return db.$transaction(async (tx) => {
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

  return db.$transaction(async (tx) => {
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
  return db.$transaction(async (tx) => {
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

export async function listUsers() {
  const users = await db.user.findMany({
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    include: {
      role: { select: { id: true, name: true, code: true } },
      staffProfile: { select: { id: true, code: true, designation: true } },
      _count: { select: { sessions: { where: { revokedAt: null } } } },
    },
  });

  const now = new Date();

  return users.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    status: u.status,
    roleId: u.role.id,
    roleName: u.role.name,
    roleCode: u.role.code,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt,
    lockedUntil: u.lockedUntil && u.lockedUntil > now ? u.lockedUntil : null,
    failedLoginCount: u.failedLoginCount,
    staffCode: u.staffProfile?.code ?? null,
    designation: u.staffProfile?.designation ?? null,
    activeSessions: u._count.sessions,
  }));
}

export async function listSessions() {
  const sessions = await db.session.findMany({
    orderBy: { lastActiveAt: "desc" },
    take: 200,
    include: { user: { select: { id: true, fullName: true, email: true, role: { select: { name: true } } } } },
  });

  const now = new Date();

  return sessions.map((s) => ({
    id: s.id,
    userId: s.user.id,
    userName: s.user.fullName,
    userEmail: s.user.email,
    roleName: s.user.role.name,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    createdAt: s.createdAt,
    lastActiveAt: s.lastActiveAt,
    expiresAt: s.expiresAt,
    revokedAt: s.revokedAt,
    revokedReason: s.revokedReason,
    isLive: !s.revokedAt && s.expiresAt > now,
  }));
}

export async function listRolesWithPermissions() {
  const roles = await db.role.findMany({
    orderBy: { name: "asc" },
    include: {
      permissions: { include: { permission: { select: { code: true, module: true, description: true } } } },
      _count: { select: { users: true } },
    },
  });

  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    description: r.description,
    isSystem: r.isSystem,
    userCount: r._count.users,
    permissions: r.permissions.map((rp) => rp.permission.code),
    isSuperAdmin: r.code === SUPER_ADMIN_CODE,
  }));
}

export async function listAuditLog({ limit = 200, action, userId } = {}) {
  const entries = await db.auditLog.findMany({
    where: { ...(action ? { action } : {}), ...(userId ? { userId } : {}) },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { user: { select: { fullName: true, email: true } } },
  });

  return entries.map((e) => ({
    id: e.id,
    action: e.action,
    entity: e.entity,
    entityId: e.entityId,
    summary: e.summary,
    changes: e.changes,
    metadata: e.metadata,
    ipAddress: e.ipAddress,
    createdAt: e.createdAt,
    userName: e.user?.fullName ?? "System",
    userEmail: e.user?.email ?? null,
  }));
}

export async function createUser(input, session) {
  const organizationId = session.user.organizationId;

  const existing = await db.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict(`A user with that email already exists.`);

  return db.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { id: input.roleId } });
    if (!role) throw notFound("Role");

    const passwordHash = await hashPassword(input.temporaryPassword);

    const user = await tx.user.create({
      data: {
        organizationId,
        email: input.email,
        fullName: input.fullName,
        phone: input.phone ?? null,
        passwordHash,
        status: "ACTIVE",
        roleId: role.id,
        /* Issued passwords are always temporary. */
        mustChangePassword: true,
        passwordChangedAt: new Date(),
      },
    });

    if (input.staffId) {
      await tx.staff.update({ where: { id: input.staffId }, data: { userId: user.id } });
    }

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "User",
      entityId: user.id,
      summary: `Created console account for ${user.fullName} (${user.email}) as ${role.name}`,
      metadata: { role: role.code },
    });

    return user;
  });
}

export async function updateUser(input, session) {
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: input.userId }, include: { role: true } });
    if (!user) throw notFound("User");

    /* Guard against locking everybody out of the console. */
    if (user.role.code === SUPER_ADMIN_CODE) {
      const losingSuperAdmin =
        (input.roleId && input.roleId !== user.roleId) || (input.status && input.status !== "ACTIVE");

      if (losingSuperAdmin) {
        const others = await tx.user.count({
          where: { role: { code: SUPER_ADMIN_CODE }, status: "ACTIVE", id: { not: user.id } },
        });
        if (others === 0) {
          throw ruleViolation(
            "That is the last active super admin. Promote somebody else first, or nobody will be able to manage the console."
          );
        }
      }
    }

    const updated = await tx.user.update({
      where: { id: user.id },
      data: {
        ...(input.fullName ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone ?? null } : {}),
        ...(input.roleId ? { roleId: input.roleId } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
      include: { role: true },
    });

    /* Deactivating somebody should end their sessions immediately, not at expiry. */
    if (input.status && input.status !== "ACTIVE") {
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: `Account ${input.status.toLowerCase()}` },
      });
    }

    await recordAudit({
      tx,
      session,
      action: input.roleId && input.roleId !== user.roleId ? "ROLE_CHANGE" : "UPDATE",
      entity: "User",
      entityId: user.id,
      summary:
        input.roleId && input.roleId !== user.roleId
          ? `Changed ${user.fullName}'s role from ${user.role.name} to ${updated.role.name}`
          : `Updated ${user.fullName}`,
      before: { role: user.role.code, status: user.status },
      after: { role: updated.role.code, status: updated.status },
    });

    return updated;
  });
}

export async function resetUserPassword(input, session) {
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: input.userId } });
    if (!user) throw notFound("User");

    const passwordHash = await hashPassword(input.temporaryPassword);

    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: true,
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });

    /* Every existing session was opened under the old password. */
    const revoked = await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: "Password reset by an administrator" },
    });

    await recordAudit({
      tx,
      session,
      action: "PASSWORD_RESET",
      entity: "User",
      entityId: user.id,
      summary: `Reset ${user.fullName}'s password and revoked ${revoked.count} session(s)`,
      metadata: { sessionsRevoked: revoked.count },
    });

    return { userId: user.id, sessionsRevoked: revoked.count };
  });
}

export async function revokeSession(input, session) {
  return db.$transaction(async (tx) => {
    const target = await tx.session.findUnique({
      where: { id: input.sessionId },
      include: { user: { select: { fullName: true } } },
    });
    if (!target) throw notFound("Session");
    if (target.revokedAt) throw ruleViolation("That session has already been revoked.");

    await tx.session.update({
      where: { id: target.id },
      data: { revokedAt: new Date(), revokedReason: input.reason ?? "Revoked by an administrator" },
    });

    await recordAudit({
      tx,
      session,
      action: "SESSION_REVOKE",
      entity: "Session",
      entityId: target.id,
      summary: `Revoked a session for ${target.user.fullName}`,
      metadata: { reason: input.reason ?? null },
    });

    return { sessionId: target.id };
  });
}

export async function setRolePermissions(input, session) {
  return db.$transaction(async (tx) => {
    const role = await tx.role.findUnique({
      where: { id: input.roleId },
      include: { permissions: { include: { permission: true } } },
    });
    if (!role) throw notFound("Role");
    if (role.code === SUPER_ADMIN_CODE) {
      throw ruleViolation("The super admin role always holds every permission and cannot be narrowed.");
    }

    const unknown = input.permissionCodes.filter((c) => !PERMISSION_CODES.includes(c));
    if (unknown.length > 0) throw ruleViolation(`Unknown permission: ${unknown[0]}`);

    const before = role.permissions.map((rp) => rp.permission.code).sort();
    const permissions = await tx.permission.findMany({ where: { code: { in: input.permissionCodes } } });

    await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (permissions.length > 0) {
      await tx.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id, grantedById: session.user.id })),
        skipDuplicates: true,
      });
    }

    const after = permissions.map((p) => p.code).sort();
    const added = after.filter((c) => !before.includes(c));
    const removed = before.filter((c) => !after.includes(c));

    await recordAudit({
      tx,
      session,
      action: "PERMISSION_CHANGE",
      entity: "Role",
      entityId: role.id,
      summary: `Changed ${role.name}: ${added.length} granted, ${removed.length} revoked`,
      metadata: { added, removed, total: after.length },
    });

    return { roleId: role.id, granted: after.length, added: added.length, removed: removed.length };
  });
}

export async function createRole(input, session) {
  const organizationId = session.user.organizationId;

  const existing = await db.role.findUnique({
    where: { organizationId_code: { organizationId, code: input.code } },
  });
  if (existing) throw conflict(`A role with code ${input.code} already exists.`);

  return db.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        organizationId,
        name: input.name,
        code: input.code,
        description: input.description ?? null,
        isSystem: false,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Role",
      entityId: role.id,
      summary: `Created role ${role.name} with no permissions yet`,
    });

    return role;
  });
}

/* --------------------------------------------------------------------------
   Settings
   -------------------------------------------------------------------------- */

export async function listSettings() {
  const settings = await db.setting.findMany({
    orderBy: [{ category: "asc" }, { key: "asc" }],
  });

  return settings
    .filter((s) => !s.isSecret)
    .map((s) => ({
      key: s.key,
      value: s.value,
      valueType: s.valueType,
      category: s.category,
      label: s.label,
      description: s.description,
    }));
}

export async function updateSettings(input, session) {
  const organizationId = session.user.organizationId;

  return db.$transaction(async (tx) => {
    const changed = [];

    for (const { key, value } of input.settings) {
      const existing = await tx.setting.findUnique({
        where: { organizationId_key: { organizationId, key } },
      });
      if (!existing) throw notFound(`Setting ${key}`);
      if (existing.isSecret) throw ruleViolation(`${key} cannot be edited from the console.`);
      if (existing.value === value) continue;

      await tx.setting.update({
        where: { id: existing.id },
        data: { value, updatedById: session.user.id },
      });
      changed.push({ key, from: existing.value, to: value });
    }

    if (changed.length > 0) {
      await recordAudit({
        tx,
        session,
        action: "SETTINGS_CHANGE",
        entity: "Setting",
        summary: `Changed ${changed.length} setting${changed.length === 1 ? "" : "s"}: ${changed
          .map((c) => c.key)
          .join(", ")}`,
        metadata: { changed },
      });
    }

    return { changed: changed.length };
  });
}

export async function updateOrganization(input, session) {
  const organizationId = session.user.organizationId;

  return db.$transaction(async (tx) => {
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
