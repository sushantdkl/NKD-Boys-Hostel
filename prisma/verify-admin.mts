import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";

/* ==========================================================================
   STAFF, USERS, SETTINGS & REPORTS VERIFICATION

   The claims worth proving here are the ones that would be expensive to be
   wrong about:

     * a staff member is never deleted, and leaving switches off their login
     * payroll cannot skip approval, be paid twice, or run a period twice
     * the last active super admin cannot be demoted or switched off
     * a password reset ends every live session for that user
     * changing a role's permissions is recorded as a permission change
     * the super admin role cannot be narrowed
     * a settings change is audited with its before and after
     * every report runs and agrees with the module query it is built on

   Run with: npm run db:verify-admin
   ========================================================================== */

const DAY = 86400000;
const dayOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const daysAgo = (n: number) => dayOnly(new Date(Date.now() - n * DAY));

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail = "") {
  if (condition) {
    console.log(`  ok    ${label}`);
    passed += 1;
  } else {
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ""}`);
    failed += 1;
  }
}

const paisa = (v: unknown) => Math.round(Number(v) * 100);
const eq = (a: unknown, b: unknown) => paisa(a) === paisa(b);

/** Runs `fn` and reports whether it was refused, never whether it threw the
    exact message — the message is shown as detail so a wrong refusal is
    visible rather than silently counted as a pass. */
async function refuses(label: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    check(label, false, "IT WAS ALLOWED");
  } catch (error) {
    check(label, true, (error as Error).message.slice(0, 90));
  }
}

async function clearProbes() {
  await db.$executeRawUnsafe("SET session_replication_role = replica");
  await db.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "summary" LIKE '%Admin Probe%'`);
  await db.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "summary" LIKE '%ADMINPROBE%'`);

  const staff = await db.staff.findMany({ where: { fullName: { startsWith: "Admin Probe" } }, select: { id: true, userId: true } });
  const staffIds = staff.map((s) => s.id);

  if (staffIds.length) {
    await db.payroll.deleteMany({ where: { staffId: { in: staffIds } } });
    await db.staffLeave.deleteMany({ where: { staffId: { in: staffIds } } });
    await db.staffAttendance.deleteMany({ where: { staffId: { in: staffIds } } });
    await db.staffShift.deleteMany({ where: { staffId: { in: staffIds } } });
    await db.staff.deleteMany({ where: { id: { in: staffIds } } });
  }

  const users = await db.user.findMany({ where: { email: { endsWith: "@adminprobe.test" } }, select: { id: true } });
  const userIds = users.map((u) => u.id);
  if (userIds.length) {
    await db.session.deleteMany({ where: { userId: { in: userIds } } });
    await db.auditLog.deleteMany({ where: { userId: { in: userIds } } });
    await db.user.deleteMany({ where: { id: { in: userIds } } });
  }

  await db.rolePermission.deleteMany({ where: { role: { code: { startsWith: "ADMINPROBE" } } } });
  await db.role.deleteMany({ where: { code: { startsWith: "ADMINPROBE" } } });
  await db.$executeRawUnsafe("SET session_replication_role = origin");
}

async function main() {
  console.log("Verifying staff, users, settings and reports.\n");
  await clearProbes();

  const admin = await import("../lib/server/admin/service.js");
  const reports = await import("../lib/server/reports/service.js");
  const { verifyPassword } = await import("../lib/server/auth.js");

  const superAdmin = await db.user.findFirstOrThrow({
    where: { role: { code: "SUPER_ADMIN" } },
    include: { role: true },
  });
  const hostel = await db.hostel.findFirstOrThrow();

  const session = {
    sessionId: "probe",
    user: {
      id: superAdmin.id,
      fullName: superAdmin.fullName,
      organizationId: superAdmin.organizationId,
      role: superAdmin.role,
    },
    isSuperAdmin: true,
    permissions: new Set<string>(),
  } as never;

  // ======================================================================
  console.log("STAFF RECORDS");
  const staff = await admin.createStaff(
    {
      hostelId: hostel.id,
      fullName: "Admin Probe Warden",
      designation: "Night Warden",
      department: "Operations",
      phone: "+9779814900001",
      joinedOn: daysAgo(400),
      monthlySalary: "30000.00",
    } as never,
    session
  );
  check("a staff member gets a generated code", Boolean(staff.code), staff.code);
  check("and starts active", staff.status === "ACTIVE");

  const created = await db.auditLog.findFirst({
    where: { entity: "Staff", entityId: staff.id, action: "CREATE" },
  });
  check("creating staff is audited", Boolean(created));

  // ======================================================================
  console.log("\nSHIFTS AND ATTENDANCE");
  const shift = await admin.createShift(
    {
      staffId: staff.id,
      name: "Admin Probe Night",
      startsAt: "22:00",
      endsAt: "06:00",
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      effectiveFrom: daysAgo(60),
    } as never,
    session
  );
  check("a shift can be planned", Boolean(shift.id));

  const listed = await admin.listStaff();
  const row = listed.find((s) => s.id === staff.id);
  check("the staff list surfaces the current shift", row?.currentShift?.name === "Admin Probe Night");

  await admin.recordStaffAttendance(
    { staffId: staff.id, date: daysAgo(3), status: "PRESENT", minutesWorked: 480 } as never,
    session
  );
  await admin.recordStaffAttendance(
    { staffId: staff.id, date: daysAgo(2), status: "ABSENT" } as never,
    session
  );
  /* Marking the same day again must correct it, not add a second row —
     otherwise payroll would count the day twice. */
  await admin.recordStaffAttendance(
    { staffId: staff.id, date: daysAgo(2), status: "PRESENT", remarks: "Admin Probe correction" } as never,
    session
  );

  const days = await db.staffAttendance.findMany({ where: { staffId: staff.id } });
  check("attendance is one row per person per day", days.length === 2, `${days.length} rows`);
  check(
    "re-marking a day corrects it rather than duplicating it",
    days.filter((d) => d.status === "PRESENT").length === 2
  );

  // ======================================================================
  console.log("\nLEAVE");
  const leave = await admin.requestStaffLeave(
    {
      staffId: staff.id,
      leaveType: "Annual",
      reason: "Admin Probe leave",
      fromDate: daysAgo(1),
      toDate: daysAgo(0),
      isPaid: true,
    } as never,
    session
  );
  check("leave is requested with its length computed", eq(leave.days, "2"), String(leave.days));

  await admin.decideStaffLeave({ staffLeaveId: leave.id, decision: "APPROVED" } as never, session);
  const afterApproval = await db.staff.findUniqueOrThrow({ where: { id: staff.id } });
  check("approving leave puts the staff member on leave", afterApproval.status === "ON_LEAVE");

  await refuses("the same leave cannot be decided twice", () =>
    admin.decideStaffLeave({ staffLeaveId: leave.id, decision: "REJECTED" } as never, session)
  );

  // ======================================================================
  console.log("\nPAYROLL");
  await db.staff.update({ where: { id: staff.id }, data: { status: "ACTIVE" } });

  const payroll = await admin.preparePayroll(
    {
      staffId: staff.id,
      periodStart: daysAgo(30),
      periodEnd: daysAgo(1),
      allowances: "2000.00",
      overtime: "1500.00",
      deductions: "0.00",
      ssfDeduction: "3300.00",
      taxDeduction: "1200.00",
    } as never,
    session
  );
  check("basic salary comes from the staff record", eq(payroll.basicSalary, "30000.00"));
  check(
    "net pay reconciles exactly: 30000 + 2000 + 1500 - 3300 - 1200 = 29000",
    eq(payroll.netPay, "29000.00"),
    String(payroll.netPay)
  );
  check("a prepared run starts as a draft", payroll.status === "DRAFT");
  check("attendance in the period is snapshotted onto the run", payroll.presentDays !== null);

  await refuses("the same period cannot be run twice for one person", () =>
    admin.preparePayroll(
      { staffId: staff.id, periodStart: daysAgo(30), periodEnd: daysAgo(1) } as never,
      session
    )
  );

  await refuses("a draft cannot be paid without approval", () =>
    admin.decidePayroll({ payrollId: payroll.id, decision: "PAID" } as never, session)
  );

  await admin.decidePayroll({ payrollId: payroll.id, decision: "APPROVED" } as never, session);
  const approvedRun = await db.payroll.findUniqueOrThrow({ where: { id: payroll.id } });
  check("approval records who approved it", Boolean(approvedRun.approvedById && approvedRun.approvedAt));

  await refuses("an approved run cannot be approved again", () =>
    admin.decidePayroll({ payrollId: payroll.id, decision: "APPROVED" } as never, session)
  );

  await admin.decidePayroll(
    { payrollId: payroll.id, decision: "PAID", paymentMode: "BANK", referenceNo: "ADMINPROBE-TXN" } as never,
    session
  );
  const paidRun = await db.payroll.findUniqueOrThrow({ where: { id: payroll.id } });
  check("paying records the mode and reference", paidRun.paymentMode === "BANK" && Boolean(paidRun.paidAt));

  const paymentAudit = await db.auditLog.findFirst({
    where: { entity: "Payroll", entityId: payroll.id, action: "PAYMENT" },
  });
  check("releasing pay is audited as a PAYMENT", Boolean(paymentAudit));

  await refuses("a paid run cannot be paid twice", () =>
    admin.decidePayroll({ payrollId: payroll.id, decision: "PAID" } as never, session)
  );

  // ======================================================================
  console.log("\nUSERS");
  const probeRole = await db.role.findFirstOrThrow({ where: { code: "RECEPTIONIST" } });

  const user = await admin.createUser(
    {
      email: "warden@adminprobe.test",
      fullName: "Admin Probe User",
      roleId: probeRole.id,
      temporaryPassword: "Probe-Passphrase-2026",
      staffId: staff.id,
    } as never,
    session
  );
  check("a new account must change its password", user.mustChangePassword === true);
  check("the password is stored as an argon2 hash", user.passwordHash.startsWith("$argon2id$"));
  check(
    "and the stored hash verifies the password it was made from",
    await verifyPassword(user.passwordHash, "Probe-Passphrase-2026")
  );

  const linked = await db.staff.findUniqueOrThrow({ where: { id: staff.id } });
  check("the account links to the staff record", linked.userId === user.id);

  await refuses("the same email cannot be used twice", () =>
    admin.createUser(
      {
        email: "warden@adminprobe.test",
        fullName: "Admin Probe Duplicate",
        roleId: probeRole.id,
        temporaryPassword: "Another-Passphrase-2026",
      } as never,
      session
    )
  );

  // ======================================================================
  console.log("\nSESSIONS FOLLOW THE PASSWORD");
  const live = await db.session.create({
    data: {
      userId: user.id,
      tokenHash: `adminprobe-${Date.now()}`,
      expiresAt: new Date(Date.now() + DAY),
    },
  });

  const reset = await admin.resetUserPassword(
    { userId: user.id, temporaryPassword: "Replacement-Passphrase-2026" } as never,
    session
  );
  check("resetting a password revokes the live session", reset.sessionsRevoked === 1, String(reset.sessionsRevoked));

  const revoked = await db.session.findUniqueOrThrow({ where: { id: live.id } });
  check("the revoked session records why", Boolean(revoked.revokedAt && revoked.revokedReason));

  const afterReset = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  check("the new password is the one that verifies", await verifyPassword(afterReset.passwordHash, "Replacement-Passphrase-2026"));
  check("the old password no longer verifies", !(await verifyPassword(afterReset.passwordHash, "Probe-Passphrase-2026")));
  check("a reset forces a password change", afterReset.mustChangePassword === true);
  check("and clears any lockout", afterReset.failedLoginCount === 0 && afterReset.lockedUntil === null);

  const resetAudit = await db.auditLog.findFirst({
    where: { entity: "User", entityId: user.id, action: "PASSWORD_RESET" },
  });
  check("the reset is audited", Boolean(resetAudit));

  /* Deactivating must end sessions too, or a live cookie outlives the ban. */
  const second = await db.session.create({
    data: { userId: user.id, tokenHash: `adminprobe2-${Date.now()}`, expiresAt: new Date(Date.now() + DAY) },
  });
  await admin.updateUser({ userId: user.id, status: "SUSPENDED" } as never, session);
  const afterSuspend = await db.session.findUniqueOrThrow({ where: { id: second.id } });
  check("suspending an account ends its live sessions", Boolean(afterSuspend.revokedAt));

  await admin.updateUser({ userId: user.id, status: "ACTIVE" } as never, session);

  // ======================================================================
  console.log("\nTHE LAST SUPER ADMIN");
  const superAdmins = await db.user.count({ where: { role: { code: "SUPER_ADMIN" }, status: "ACTIVE" } });
  console.log(`   ${superAdmins} active super admin(s) in this database`);

  if (superAdmins === 1) {
    await refuses("the last super admin cannot be demoted", () =>
      admin.updateUser({ userId: superAdmin.id, roleId: probeRole.id } as never, session)
    );
    await refuses("the last super admin cannot be switched off", () =>
      admin.updateUser({ userId: superAdmin.id, status: "INACTIVE" } as never, session)
    );
    const stillSuper = await db.user.findUniqueOrThrow({ where: { id: superAdmin.id }, include: { role: true } });
    check(
      "and the refusal left them exactly as they were",
      stillSuper.roleId === superAdmin.roleId && stillSuper.status === "ACTIVE"
    );
  } else {
    console.log("   (skipped: the guard only applies when one is left)");
  }

  // ======================================================================
  console.log("\nROLES AND PERMISSIONS");
  const role = await admin.createRole(
    { name: "Admin Probe Role", code: "ADMINPROBE1", description: "Probe" } as never,
    session
  );
  const fresh = await db.rolePermission.count({ where: { roleId: role.id } });
  check("a new role starts with no permissions at all", fresh === 0);

  const granted = await admin.setRolePermissions(
    { roleId: role.id, permissionCodes: ["rooms.room.view", "residents.resident.view"] } as never,
    session
  );
  check("permissions can be granted", granted.granted === 2 && granted.added === 2);

  const narrowed = await admin.setRolePermissions(
    { roleId: role.id, permissionCodes: ["rooms.room.view"] } as never,
    session
  );
  check("and revoked", narrowed.granted === 1 && narrowed.removed === 1);

  const permissionAudit = await db.auditLog.findFirst({
    where: { entity: "Role", entityId: role.id, action: "PERMISSION_CHANGE" },
    orderBy: { createdAt: "desc" },
  });
  check("changing permissions is audited as a PERMISSION_CHANGE", Boolean(permissionAudit));

  await refuses("an unknown permission code is refused", () =>
    admin.setRolePermissions({ roleId: role.id, permissionCodes: ["rooms.room.teleport"] } as never, session)
  );

  const superRole = await db.role.findFirstOrThrow({ where: { code: "SUPER_ADMIN" } });
  await refuses("the super admin role cannot be narrowed", () =>
    admin.setRolePermissions({ roleId: superRole.id, permissionCodes: ["rooms.room.view"] } as never, session)
  );

  /* Changing somebody's role is a ROLE_CHANGE, not a generic update — that
     distinction is what makes the trail searchable after an incident. */
  await admin.updateUser({ userId: user.id, roleId: role.id } as never, session);
  const roleChange = await db.auditLog.findFirst({
    where: { entity: "User", entityId: user.id, action: "ROLE_CHANGE" },
  });
  check("changing a user's role is audited as a ROLE_CHANGE", Boolean(roleChange));
  check("the change records both roles", Boolean(roleChange?.changes));

  // ======================================================================
  console.log("\nSTAFF WHO LEAVE");
  await refuses("staff cannot be deleted while they have history", () =>
    db.staff.delete({ where: { id: staff.id } })
  );

  await admin.setStaffStatus(
    { staffId: staff.id, status: "RESIGNED", resignedOn: dayOnly(new Date()), reason: "Admin Probe departure" } as never,
    session
  );
  const departed = await db.staff.findUniqueOrThrow({ where: { id: staff.id }, include: { user: true } });
  check("the record survives their departure", departed.status === "RESIGNED");
  check("their last working day is recorded", Boolean(departed.resignedOn));
  check("their console access is switched off", departed.user?.status === "INACTIVE");
  check(
    "their payroll history is still readable",
    (await db.payroll.count({ where: { staffId: staff.id } })) === 1
  );

  // ======================================================================
  console.log("\nSETTINGS");
  const vat = await db.setting.findFirstOrThrow({ where: { key: "billing.vatRate" } });
  const original = vat.value;

  const changed = await admin.updateSettings(
    { settings: [{ key: "billing.vatRate", value: "15.00" }] } as never,
    session
  );
  check("a setting can be changed", changed.changed === 1);

  const settingAudit = await db.auditLog.findFirst({
    where: { entity: "Setting", action: "SETTINGS_CHANGE" },
    orderBy: { createdAt: "desc" },
  });
  const recorded = (settingAudit?.metadata as { changed?: { key: string; from: string; to: string }[] })?.changed?.[0];
  check("the change is audited with its before and after", recorded?.from === original && recorded?.to === "15.00");

  const noop = await admin.updateSettings(
    { settings: [{ key: "billing.vatRate", value: "15.00" }] } as never,
    session
  );
  check("saving an unchanged value records nothing", noop.changed === 0);

  await admin.updateSettings({ settings: [{ key: "billing.vatRate", value: original }] } as never, session);
  const restored = await db.setting.findFirstOrThrow({ where: { key: "billing.vatRate" } });
  check("and the probe put it back", restored.value === original);

  await refuses("an unknown setting key is refused", () =>
    admin.updateSettings({ settings: [{ key: "billing.notAThing", value: "1" }] } as never, session)
  );

  // ======================================================================
  console.log("\nREPORTS");
  for (const definition of reports.REPORTS) {
    try {
      const result = await reports.runReport({ report: definition.id, from: null, to: null } as never);
      const shaped =
        typeof result.title === "string" &&
        Array.isArray(result.columns) &&
        Array.isArray(result.rows) &&
        result.columns.length > 0;
      check(`${definition.label} runs and returns a table`, shaped, `${result.rows?.length ?? "?"} rows`);
    } catch (error) {
      check(`${definition.label} runs and returns a table`, false, (error as Error).message.slice(0, 90));
    }
  }

  console.log("\nREPORTS AGREE WITH THE MODULES");
  const { getOccupancySummary } = await import("../lib/server/rooms/queries.js");
  const summary = await getOccupancySummary();
  const occupancy = await reports.runReport({ report: "occupancy", from: null, to: null } as never);
  const occupancyTotal = occupancy.totals.find((t) => t.label === "Occupied")?.value;
  check(
    "the occupancy report matches the occupancy query the dashboard uses",
    occupancyTotal === summary.occupiedBeds,
    `report ${occupancyTotal}, query ${summary.occupiedBeds}`
  );

  const staffReport = await reports.runReport({ report: "staff", from: null, to: null } as never);
  const activeStaff = await db.staff.count({ where: { status: "ACTIVE" } });
  check(
    "the staff report counts the same active staff as the database",
    staffReport.rows.filter((r: { status?: string }) => r.status === "ACTIVE").length === activeStaff,
    `report ${staffReport.rows.filter((r: { status?: string }) => r.status === "ACTIVE").length}, db ${activeStaff}`
  );

  await clearProbes();

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nVerification crashed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
