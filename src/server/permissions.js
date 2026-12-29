/* ==========================================================================
   PERMISSION CATALOGUE

   The single source of truth for what the system can authorise. The seed
   script mirrors this into the Permission table; `requirePermission` checks
   codes from this list on the server; the console uses the same codes to decide
   what to render.

   Rendering is a courtesy. The server check is the security boundary.

   Code shape: `<module>.<subject>.<action>`
   ========================================================================== */

/** @type {{ code: string, module: string, action: string, description: string }[]} */
const RAW = [
  // --- dashboard ---------------------------------------------------------
  ["dashboard.view", "dashboard", "view", "See the operations dashboard"],

  // --- rooms & beds ------------------------------------------------------
  ["rooms.room.view", "rooms", "view", "View rooms, floors and the bed map"],
  ["rooms.room.create", "rooms", "create", "Add rooms and beds"],
  ["rooms.room.update", "rooms", "update", "Edit rooms, beds and their status"],
  ["rooms.room.archive", "rooms", "archive", "Archive a room or bed"],
  ["rooms.type.manage", "rooms", "manage", "Create and edit room types and rates"],
  ["rooms.bed.assign", "rooms", "assign", "Assign a resident to a bed"],
  ["rooms.bed.release", "rooms", "release", "Release a bed assignment"],

  // --- residents ---------------------------------------------------------
  ["residents.resident.view", "residents", "view", "View residents and guests"],
  ["residents.resident.create", "residents", "create", "Admit a new resident"],
  ["residents.resident.update", "residents", "update", "Edit resident details"],
  ["residents.resident.checkout", "residents", "checkout", "Check out a resident and close their stay"],
  ["residents.resident.checkout_with_dues", "residents", "checkout", "Check out a resident who still owes money"],
  ["residents.resident.blacklist", "residents", "blacklist", "Blacklist a resident"],
  ["residents.document.view", "residents", "view", "View resident documents and KYC"],
  ["residents.document.manage", "residents", "manage", "Upload and remove resident documents"],
  ["residents.document.verify", "residents", "verify", "Verify or reject a KYC document"],

  // --- attendance & leave ------------------------------------------------
  ["attendance.event.view", "attendance", "view", "View attendance events and the live feed"],
  ["attendance.event.record", "attendance", "record", "Record an in/out event"],
  ["attendance.event.correct", "attendance", "correct", "Append a manual correction to attendance"],
  ["attendance.leave.view", "attendance", "view", "View leave requests"],
  ["attendance.leave.request", "attendance", "request", "Raise a leave request"],
  ["attendance.leave.decide", "attendance", "decide", "Approve or reject leave"],

  // --- mess --------------------------------------------------------------
  ["mess.plan.view", "mess", "view", "View meal plans, menus and counts"],
  ["mess.plan.manage", "mess", "manage", "Create and edit meal plans"],
  ["mess.menu.manage", "mess", "manage", "Plan menus and record served counts"],
  ["mess.subscription.manage", "mess", "manage", "Subscribe residents to meal plans"],

  // --- billing -----------------------------------------------------------
  ["billing.invoice.view", "billing", "view", "View invoices"],
  ["billing.invoice.create", "billing", "create", "Create draft invoices"],
  ["billing.invoice.issue", "billing", "issue", "Issue an invoice, making it immutable"],
  ["billing.invoice.void", "billing", "void", "Void or credit an issued invoice"],
  ["billing.discount.apply", "billing", "discount", "Apply a discount to an invoice line"],
  ["billing.payment.view", "billing", "view", "View payments and receipts"],
  ["billing.payment.record", "billing", "record", "Record a payment and issue a receipt"],
  ["billing.payment.reverse", "billing", "reverse", "Reverse a payment"],
  ["billing.refund.request", "billing", "request", "Raise a refund request"],
  ["billing.refund.approve", "billing", "approve", "Approve and process a refund"],
  ["billing.plan.manage", "billing", "manage", "Set up one-shot or installment payment plans"],

  // --- accounts ----------------------------------------------------------
  ["accounts.ledger.view", "accounts", "view", "View the ledger, ageing and collections"],
  ["accounts.expense.view", "accounts", "view", "View expenses"],
  ["accounts.expense.create", "accounts", "create", "Record an expense"],
  ["accounts.expense.approve", "accounts", "approve", "Approve an expense for payment"],
  ["accounts.vendor.view", "accounts", "view", "View vendors and balances"],
  ["accounts.vendor.manage", "accounts", "manage", "Create and edit vendors"],
  ["accounts.po.view", "accounts", "view", "View purchase orders"],
  ["accounts.po.manage", "accounts", "manage", "Raise and receive purchase orders"],

  // --- inventory & assets ------------------------------------------------
  ["inventory.stock.view", "inventory", "view", "View stock levels and movements"],
  ["inventory.stock.manage", "inventory", "manage", "Record stock movements and adjustments"],
  ["inventory.asset.view", "inventory", "view", "View furniture and assets"],
  ["inventory.asset.manage", "inventory", "manage", "Create, allocate and write off assets"],
  ["inventory.damage.report", "inventory", "report", "Report damage against an asset"],
  ["inventory.damage.resolve", "inventory", "resolve", "Decide repair, replace or write-off"],

  // --- housekeeping & maintenance ----------------------------------------
  ["housekeeping.task.view", "housekeeping", "view", "View cleaning tasks and the daily report"],
  ["housekeeping.task.manage", "housekeeping", "manage", "Create, assign and complete cleaning tasks"],
  ["housekeeping.task.verify", "housekeeping", "verify", "Verify a completed cleaning task"],
  ["maintenance.request.view", "maintenance", "view", "View maintenance requests"],
  ["maintenance.request.manage", "maintenance", "manage", "Raise, assign and close maintenance"],

  // --- laundry -----------------------------------------------------------
  ["laundry.order.view", "laundry", "view", "View laundry orders"],
  ["laundry.order.manage", "laundry", "manage", "Take in, progress and deliver laundry"],
  ["laundry.pricing.manage", "laundry", "manage", "Edit the laundry price list"],

  // --- complaints & notices ----------------------------------------------
  ["complaints.complaint.view", "complaints", "view", "View complaints"],
  ["complaints.complaint.create", "complaints", "create", "Log a complaint"],
  ["complaints.complaint.manage", "complaints", "manage", "Assign, progress and resolve complaints"],
  ["notices.notice.view", "notices", "view", "View the notice board"],
  ["notices.notice.manage", "notices", "manage", "Publish and withdraw notices"],
  ["notices.visitor.view", "notices", "view", "View the visitor log"],
  ["notices.visitor.manage", "notices", "manage", "Record visitor check-in and check-out"],

  // --- staff -------------------------------------------------------------
  ["staff.record.view", "staff", "view", "View staff records"],
  ["staff.record.manage", "staff", "manage", "Create and edit staff records"],
  ["staff.shift.manage", "staff", "manage", "Plan shift schedules"],
  ["staff.attendance.manage", "staff", "manage", "Record staff attendance"],
  ["staff.leave.decide", "staff", "decide", "Approve or reject staff leave"],
  ["staff.payroll.view", "staff", "view", "View payroll"],
  ["staff.payroll.manage", "staff", "manage", "Prepare payroll"],
  ["staff.payroll.approve", "staff", "approve", "Approve and pay payroll"],

  // --- users & security --------------------------------------------------
  ["users.user.view", "users", "view", "View console user accounts"],
  ["users.user.manage", "users", "manage", "Create, edit, activate and deactivate users"],
  ["users.user.reset_password", "users", "manage", "Reset another user's password"],
  ["users.role.view", "users", "view", "View roles and permissions"],
  ["users.role.manage", "users", "manage", "Create roles and change their permissions"],
  ["users.session.view", "users", "view", "View active sessions"],
  ["users.session.revoke", "users", "revoke", "Revoke another user's session"],
  ["users.audit.view", "users", "view", "Read the audit trail"],

  // --- reports -----------------------------------------------------------
  ["reports.report.view", "reports", "view", "Run reports"],
  ["reports.report.export", "reports", "export", "Export report data"],

  // --- settings ----------------------------------------------------------
  ["settings.setting.view", "settings", "view", "View system settings"],
  ["settings.setting.manage", "settings", "manage", "Change system settings"],
];

export const PERMISSIONS = RAW.map(([code, module, action, description]) => ({
  code,
  module,
  action,
  description,
}));

export const PERMISSION_CODES = PERMISSIONS.map((p) => p.code);

/** Grouped by module, for rendering the role editor matrix. */
export const PERMISSIONS_BY_MODULE = PERMISSIONS.reduce((acc, permission) => {
  (acc[permission.module] ??= []).push(permission);
  return acc;
}, {});

/** Throws at import time if a typo ever introduces a duplicate code. */
if (new Set(PERMISSION_CODES).size !== PERMISSION_CODES.length) {
  const seen = new Set();
  const dupes = PERMISSION_CODES.filter((c) => (seen.has(c) ? true : (seen.add(c), false)));
  throw new Error(`Duplicate permission codes: ${[...new Set(dupes)].join(", ")}`);
}

/* --------------------------------------------------------------------------
   SYSTEM ROLES
   Seeded on first run. `SUPER_ADMIN` is granted every permission implicitly by
   `hasPermission`, so new permissions never need a migration to reach it.
   -------------------------------------------------------------------------- */

export const SUPER_ADMIN_CODE = "SUPER_ADMIN";

const WARDEN = PERMISSION_CODES.filter(
  (c) =>
    !c.startsWith("users.") &&
    !c.startsWith("settings.") &&
    !c.startsWith("staff.payroll.approve") &&
    c !== "billing.invoice.void" &&
    c !== "billing.payment.reverse" &&
    c !== "billing.refund.approve"
);

const ACCOUNTANT = PERMISSION_CODES.filter(
  (c) =>
    c.startsWith("billing.") ||
    c.startsWith("accounts.") ||
    c === "dashboard.view" ||
    c === "residents.resident.view" ||
    c === "rooms.room.view" ||
    c === "reports.report.view" ||
    c === "reports.report.export" ||
    c === "staff.payroll.view"
);

const RECEPTIONIST = [
  "dashboard.view",
  "rooms.room.view",
  "rooms.bed.assign",
  "residents.resident.view",
  "residents.resident.create",
  "residents.resident.update",
  "residents.document.view",
  "residents.document.manage",
  "attendance.event.view",
  "attendance.event.record",
  "attendance.leave.view",
  "attendance.leave.request",
  "billing.invoice.view",
  "billing.payment.view",
  "billing.payment.record",
  "complaints.complaint.view",
  "complaints.complaint.create",
  "notices.notice.view",
  "notices.visitor.view",
  "notices.visitor.manage",
  "laundry.order.view",
  "laundry.order.manage",
];

const HOUSEKEEPING_SUPERVISOR = [
  "dashboard.view",
  "rooms.room.view",
  "rooms.room.update",
  "housekeeping.task.view",
  "housekeeping.task.manage",
  "housekeeping.task.verify",
  "maintenance.request.view",
  "maintenance.request.manage",
  "complaints.complaint.view",
  "complaints.complaint.manage",
  "inventory.asset.view",
  "inventory.damage.report",
];

const MESS_MANAGER = [
  "dashboard.view",
  "mess.plan.view",
  "mess.plan.manage",
  "mess.menu.manage",
  "mess.subscription.manage",
  "inventory.stock.view",
  "inventory.stock.manage",
  "accounts.vendor.view",
  "accounts.po.view",
  "accounts.po.manage",
];

export const SYSTEM_ROLES = [
  {
    code: "SECURITY_DESK",
    name: "Visitor desk",
    description: "Issue and return passes without resident files or billing access.",
    permissions: ["notices.visitor.view", "notices.visitor.manage"],
  },
  {
    code: SUPER_ADMIN_CODE,
    name: "Super Admin",
    description: "Unrestricted access, including users, roles and settings.",
    permissions: PERMISSION_CODES,
  },
  {
    code: "WARDEN",
    name: "Warden",
    description: "Day-to-day running of the hostel, without financial reversals or user administration.",
    permissions: WARDEN,
  },
  {
    code: "ACCOUNTANT",
    name: "Accountant",
    description: "Billing, payments, accounts and financial reporting.",
    permissions: ACCOUNTANT,
  },
  {
    code: "RECEPTIONIST",
    name: "Receptionist",
    description: "Front desk: admissions, attendance, visitors and collections.",
    permissions: RECEPTIONIST,
  },
  {
    code: "HOUSEKEEPING",
    name: "Housekeeping Supervisor",
    description: "Cleaning, maintenance and room condition.",
    permissions: HOUSEKEEPING_SUPERVISOR,
  },
  {
    code: "MESS_MANAGER",
    name: "Mess Manager",
    description: "Menus, meal subscriptions and kitchen stock.",
    permissions: MESS_MANAGER,
  },
];
