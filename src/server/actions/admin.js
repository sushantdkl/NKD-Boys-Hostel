"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/server/auth";
import { ok, toFailure } from "@/server/result";
import {
  organizationSchema,
  payrollDecisionSchema,
  payrollSchema,
  reportSchema,
  resetPasswordSchema,
  revokeSessionSchema,
  rolePermissionsSchema,
  roleSchema,
  settingsBatchSchema,
  shiftSchema,
  staffAttendanceSchema,
  staffLeaveDecisionSchema,
  staffLeaveSchema,
  staffSchema,
  staffStatusSchema,
  userSchema,
  userUpdateSchema,
} from "@/lib/validation/admin";
import {
  createRole,
  createShift,
  createStaff,
  createUser,
  decidePayroll,
  decideStaffLeave,
  preparePayroll,
  recordStaffAttendance,
  requestStaffLeave,
  resetUserPassword,
  revokeSession,
  setRolePermissions,
  setStaffStatus,
  updateOrganization,
  updateSettings,
  updateUser,
} from "@/server/admin/service";
import { runReport } from "@/server/reports/service";
import { hostelInstant } from "@/server/settings/service";

async function withAccessWindow(input, session) {
  for (const key of ["accessStartsAt", "accessEndsAt"]) {
    if (input[key]) input[key] = await hostelInstant(input[key], session.user.organizationId);
  }
  return input;
}

function refreshStaff() {
  revalidatePath("/admin/staff");
  revalidatePath("/admin");
}

function refreshUsers() {
  revalidatePath("/admin/users");
}

/* --------------------------------------------------------------------------
   Staff
   -------------------------------------------------------------------------- */

export async function createStaffAction(payload) {
  try {
    const session = await requirePermission("staff.record.manage");
    const staff = await createStaff(staffSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: staff.id, code: staff.code, fullName: staff.fullName });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function setStaffStatusAction(payload) {
  try {
    const session = await requirePermission("staff.record.manage");
    const staff = await setStaffStatus(staffStatusSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: staff.id, status: staff.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function createShiftAction(payload) {
  try {
    const session = await requirePermission("staff.shift.manage");
    const shift = await createShift(shiftSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: shift.id, name: shift.name });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function recordStaffAttendanceAction(payload) {
  try {
    const session = await requirePermission("staff.attendance.manage");
    const row = await recordStaffAttendance(staffAttendanceSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: row.id, status: row.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function requestStaffLeaveAction(payload) {
  try {
    const session = await requirePermission("staff.record.manage");
    const leave = await requestStaffLeave(staffLeaveSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: leave.id, days: String(leave.days) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function decideStaffLeaveAction(payload) {
  try {
    const session = await requirePermission("staff.leave.decide");
    const leave = await decideStaffLeave(staffLeaveDecisionSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: leave.id, status: leave.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Payroll
   -------------------------------------------------------------------------- */

export async function preparePayrollAction(payload) {
  try {
    const session = await requirePermission("staff.payroll.manage");
    const payroll = await preparePayroll(payrollSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: payroll.id, code: payroll.code, netPay: String(payroll.netPay) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function decidePayrollAction(payload) {
  try {
    /* Approving and paying is a separate, higher permission than preparing. */
    const session = await requirePermission("staff.payroll.approve");
    const payroll = await decidePayroll(payrollDecisionSchema.parse(payload), session);
    refreshStaff();
    return ok({ id: payroll.id, code: payroll.code, status: payroll.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Users, roles and sessions
   -------------------------------------------------------------------------- */

export async function createUserAction(payload) {
  try {
    const session = await requirePermission("users.user.manage");
    const user = await createUser(await withAccessWindow(userSchema.parse(payload), session), session);
    refreshUsers();
    return ok({ id: user.id, email: user.email, fullName: user.fullName });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function updateUserAction(payload) {
  try {
    const session = await requirePermission("users.user.manage");
    const user = await updateUser(await withAccessWindow(userUpdateSchema.parse(payload), session), session);
    refreshUsers();
    return ok({ id: user.id, status: user.status, roleName: user.role.name });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function resetUserPasswordAction(payload) {
  try {
    const session = await requirePermission("users.user.reset_password");
    const result = await resetUserPassword(resetPasswordSchema.parse(payload), session);
    refreshUsers();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function revokeSessionAction(payload) {
  try {
    const session = await requirePermission("users.session.revoke");
    const result = await revokeSession(revokeSessionSchema.parse(payload), session);
    refreshUsers();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function createRoleAction(payload) {
  try {
    const session = await requirePermission("users.role.manage");
    const role = await createRole(roleSchema.parse(payload), session);
    refreshUsers();
    return ok({ id: role.id, name: role.name, code: role.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function setRolePermissionsAction(payload) {
  try {
    const session = await requirePermission("users.role.manage");
    const result = await setRolePermissions(rolePermissionsSchema.parse(payload), session);
    refreshUsers();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Settings
   -------------------------------------------------------------------------- */

export async function updateSettingsAction(payload) {
  try {
    const session = await requirePermission("settings.setting.manage");
    const result = await updateSettings(settingsBatchSchema.parse(payload), session);
    revalidatePath("/admin/settings");
    revalidatePath("/admin/billing");
    revalidatePath("/admin");
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function updateOrganizationAction(payload) {
  try {
    const session = await requirePermission("settings.setting.manage");
    const org = await updateOrganization(organizationSchema.parse(payload), session);
    revalidatePath("/admin/settings");
    revalidatePath("/admin/billing");
    return ok({ id: org.id, name: org.name, vatRate: String(org.vatRate) });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Reports

   Running a report is a read, but it is still permission-gated on the server:
   a report is the fastest way to read every resident's money at once.
   -------------------------------------------------------------------------- */

export async function runReportAction(payload) {
  try {
    await requirePermission("reports.report.view");
    const result = await runReport(reportSchema.parse(payload));
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}
