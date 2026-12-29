import { occupiedHistory } from "./occupancy.js";
import "server-only";
import { db } from "@/server/db";
import { add, subtract, sum, ZERO } from "@/server/money";
import { getOccupancySummary, listRooms } from "@/server/rooms/queries";
import { getAgeingBuckets, getBillingSummary, listDefaulters } from "@/server/billing/queries";
import { getExpenseSummary, listVendors } from "@/server/accounts/queries";
import { getInventorySummary, listAssets, listDamageReports, listStock } from "@/server/inventory/service";
import { listComplaints, listMaintenance } from "@/server/operations/service";
import { getAttendanceSummary, listLeaveRequests } from "@/server/attendance/queries";
import { getMealCounts } from "@/server/mess/queries";

/* ==========================================================================
   REPORTS

   Every report here calls the SAME query functions the module screens and the
   dashboard use. That is the point: a report is a different presentation of
   the same numbers, never a second implementation that can drift.

   Each returns `{ title, subtitle, columns, rows, totals }` so one component
   can render any of them, and the CSV export is the same data the table shows.
   ========================================================================== */

function startOfDay(date) {
  const d = date ? new Date(date) : new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function endOfDay(date) {
  const d = date ? new Date(date) : new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export const REPORTS = [
  { id: "occupancy", label: "Occupancy", group: "Property", dated: false },
  { id: "vacancies", label: "Vacancies", group: "Property", dated: false },
  { id: "admissions", label: "Admissions", group: "Residents", dated: true },
  { id: "checkouts", label: "Checkouts", group: "Residents", dated: true },
  { id: "residents", label: "Resident register", group: "Residents", dated: false },
  { id: "attendance", label: "Attendance", group: "Residents", dated: false },
  { id: "leave", label: "Leave", group: "Residents", dated: true },
  { id: "rent-expected", label: "Rent expected", group: "Money", dated: false },
  { id: "collections", label: "Collections", group: "Money", dated: true },
  { id: "overdue", label: "Overdue & ageing", group: "Money", dated: false },
  { id: "payments", label: "Payment history", group: "Money", dated: true },
  { id: "expenses", label: "Expenses", group: "Money", dated: true },
  { id: "vendors", label: "Vendor balances", group: "Money", dated: false },
  { id: "inventory", label: "Inventory", group: "Operations", dated: false },
  { id: "damaged-assets", label: "Damaged assets", group: "Operations", dated: false },
  { id: "complaints", label: "Complaints", group: "Operations", dated: false },
  { id: "maintenance", label: "Maintenance", group: "Operations", dated: false },
  { id: "meal-counts", label: "Meal counts", group: "Operations", dated: false },
  { id: "staff", label: "Staff", group: "People", dated: false },
];

export async function runReport({ report, from, to }) {
  const start = from ? startOfDay(from) : null;
  const end = to ? endOfDay(to) : null;

  switch (report) {
    case "occupancy":
      return occupancyReport();
    case "vacancies":
      return vacanciesReport();
    case "admissions":
      return admissionsReport(start, end);
    case "checkouts":
      return checkoutsReport(start, end);
    case "residents":
      return residentsReport();
    case "attendance":
      return attendanceReport();
    case "leave":
      return leaveReport(start, end);
    case "rent-expected":
      return rentExpectedReport();
    case "collections":
      return collectionsReport(start, end);
    case "overdue":
      return overdueReport();
    case "payments":
      return paymentsReport(start, end);
    case "expenses":
      return expensesReport(start, end);
    case "vendors":
      return vendorsReport();
    case "inventory":
      return inventoryReport();
    case "damaged-assets":
      return damagedAssetsReport();
    case "complaints":
      return complaintsReport();
    case "maintenance":
      return maintenanceReport();
    case "meal-counts":
      return mealCountsReport();
    case "staff":
      return staffReport();
    default:
      throw new Error(`Unknown report: ${report}`);
  }
}

/* --------------------------------------------------------------------------
   Property
   -------------------------------------------------------------------------- */

async function occupancyReport() {
  const today = iso(new Date());
  const [summary, rooms, assignments] = await Promise.all([
    getOccupancySummary(), listRooms(),
    db.bedAssignment.findMany({
      where: {status: {not:"CANCELLED"}, OR:[{releasedAt:null},{releasedAt:{gte:new Date(Date.parse(today)-49*86400000)}}]},
      select:{bedId:true, assignedFrom:true, releasedAt:true},
    }),
  ]);

  return {
    title: "Occupancy",
    history:occupiedHistory(assignments, today),
    subtitle: `${summary.occupiedBeds} of ${summary.sellableBeds} sellable beds occupied`,
    columns: [
      { key: "number", label: "Room" },
      { key: "floorName", label: "Floor" },
      { key: "roomTypeName", label: "Type" },
      { key: "occupied", label: "Occupied", numeric: true },
      { key: "sellable", label: "Sellable", numeric: true },
      { key: "rate", label: "Rate", numeric: true },
      { key: "occupancyState", label: "State" },
    ],
    rows: rooms.map((r) => ({
      ...r,
      rate: r.sellable > 0 ? `${Math.round((r.occupied / r.sellable) * 100)}%` : "—",
    })),
    totals: [
      { label: "Total beds", value: summary.totalBeds },
      { label: "Sellable", value: summary.sellableBeds },
      { label: "Occupied", value: summary.occupiedBeds },
      { label: "Occupancy", value: `${summary.occupancyRate.toFixed(1)}%` },
    ],
  };
}

async function vacanciesReport() {
  const rooms = await listRooms();
  const rows = rooms
    .filter((r) => r.sellable > r.occupied || r.occupancyState === "OFFLINE")
    .map((r) => ({ ...r, vacant: Math.max(0, r.sellable - r.occupied) }));

  return {
    title: "Vacancies",
    subtitle: `${rows.reduce((t, r) => t + r.vacant, 0)} beds available to let`,
    columns: [
      { key: "number", label: "Room" },
      { key: "floorName", label: "Floor" },
      { key: "roomTypeName", label: "Type" },
      { key: "vacant", label: "Vacant", numeric: true },
      { key: "monthlyRent", label: "Rent", money: true },
      { key: "occupancyState", label: "State" },
      { key: "notes", label: "Notes" },
    ],
    rows,
    totals: [
      { label: "Rooms with space", value: rows.filter((r) => r.vacant > 0).length },
      { label: "Beds vacant", value: rows.reduce((t, r) => t + r.vacant, 0) },
    ],
  };
}

/* --------------------------------------------------------------------------
   Residents
   -------------------------------------------------------------------------- */

async function admissionsReport(start, end) {
  const stays = await db.stay.findMany({
    where: { ...(start || end ? { admissionDate: { gte: start ?? undefined, lte: end ?? undefined } } : {}) },
    orderBy: { admissionDate: "desc" },
    include: {
      resident: { select: { code: true, fullName: true, phone: true } },
      bedAssignments: {
        orderBy: { assignedFrom: "asc" },
        take: 1,
        include: { bed: { include: { room: { select: { number: true } } } } },
      },
      createdBy: { select: { fullName: true } },
    },
  });

  const rows = stays.map((s) => ({
    admissionDate: iso(s.admissionDate),
    code: s.resident.code,
    fullName: s.resident.fullName,
    phone: s.resident.phone,
    room: s.bedAssignments[0] ? `${s.bedAssignments[0].bed.room.number} · ${s.bedAssignments[0].bed.label}` : "—",
    monthlyRent: String(s.monthlyRent),
    securityDeposit: String(s.securityDeposit),
    status: s.status,
    admittedBy: s.createdBy?.fullName ?? "—",
  }));

  return {
    title: "Admissions",
    subtitle: `${rows.length} admission${rows.length === 1 ? "" : "s"}`,
    columns: [
      { key: "admissionDate", label: "Date" },
      { key: "code", label: "Code" },
      { key: "fullName", label: "Resident" },
      { key: "phone", label: "Phone" },
      { key: "room", label: "Room / bed" },
      { key: "monthlyRent", label: "Rent", money: true },
      { key: "securityDeposit", label: "Deposit", money: true },
      { key: "status", label: "Status" },
      { key: "admittedBy", label: "By" },
    ],
    rows,
    totals: [
      { label: "Admissions", value: rows.length },
      { label: "Contracted rent", value: rows.length ? sum(rows.map((r) => r.monthlyRent)) : ZERO, money: true },
      { label: "Deposits taken", value: rows.length ? sum(rows.map((r) => r.securityDeposit)) : ZERO, money: true },
    ],
  };
}

async function checkoutsReport(start, end) {
  const stays = await db.stay.findMany({
    where: {
      status: "COMPLETED",
      ...(start || end ? { actualCheckoutDate: { gte: start ?? undefined, lte: end ?? undefined } } : {}),
    },
    orderBy: { actualCheckoutDate: "desc" },
    include: { resident: { select: { code: true, fullName: true } }, checkoutBy: { select: { fullName: true } } },
  });

  const rows = stays.map((s) => ({
    checkoutDate: iso(s.actualCheckoutDate),
    code: s.resident.code,
    fullName: s.resident.fullName,
    admissionDate: iso(s.admissionDate),
    nights: s.actualCheckoutDate
      ? Math.round((new Date(s.actualCheckoutDate) - new Date(s.admissionDate)) / 86400000)
      : 0,
    outstandingAtCheckout: s.outstandingAtCheckout ? String(s.outstandingAtCheckout) : "0.00",
    withDues: s.checkedOutWithDues ? "Yes" : "No",
    remarks: s.checkoutRemarks ?? "",
    by: s.checkoutBy?.fullName ?? "—",
  }));

  return {
    title: "Checkouts",
    subtitle: `${rows.length} checkout${rows.length === 1 ? "" : "s"}`,
    columns: [
      { key: "checkoutDate", label: "Date" },
      { key: "code", label: "Code" },
      { key: "fullName", label: "Resident" },
      { key: "admissionDate", label: "Admitted" },
      { key: "nights", label: "Days", numeric: true },
      { key: "outstandingAtCheckout", label: "Owed", money: true },
      { key: "withDues", label: "With dues" },
      { key: "by", label: "By" },
    ],
    rows,
    totals: [
      { label: "Checkouts", value: rows.length },
      { label: "Left with dues", value: rows.filter((r) => r.withDues === "Yes").length },
      {
        label: "Uncollected",
        value: rows.length ? sum(rows.map((r) => r.outstandingAtCheckout)) : ZERO,
        money: true,
      },
    ],
  };
}

async function residentsReport() {
  const residents = await db.resident.findMany({
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    include: {
      stays: {
        where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
        take: 1,
        include: {
          bedAssignments: {
            where: { status: "ACTIVE" },
            include: { bed: { include: { room: { select: { number: true } } } } },
          },
        },
      },
      guardians: { where: { isPrimary: true }, take: 1, select: { fullName: true, phone: true } },
    },
  });

  const rows = residents.map((r) => {
    const stay = r.stays[0];
    const assignment = stay?.bedAssignments[0];
    return {
      code: r.code,
      fullName: r.fullName,
      type: r.type,
      status: r.status,
      phone: r.phone,
      room: assignment ? `${assignment.bed.room.number} · ${assignment.bed.label}` : "—",
      institution: r.institutionName ?? "—",
      guardian: r.guardians[0]?.fullName ?? "—",
      guardianPhone: r.guardians[0]?.phone ?? "—",
      admissionDate: stay ? iso(stay.admissionDate) : "—",
    };
  });

  return {
    title: "Resident register",
    subtitle: `${rows.length} on record`,
    columns: [
      { key: "code", label: "Code" },
      { key: "fullName", label: "Name" },
      { key: "status", label: "Status" },
      { key: "phone", label: "Phone" },
      { key: "room", label: "Room / bed" },
      { key: "institution", label: "Institution" },
      { key: "guardian", label: "Guardian" },
      { key: "guardianPhone", label: "Guardian phone" },
      { key: "admissionDate", label: "Admitted" },
    ],
    rows,
    totals: [
      { label: "In house", value: rows.filter((r) => r.status === "ACTIVE").length },
      { label: "Checked out", value: rows.filter((r) => r.status === "CHECKED_OUT").length },
    ],
  };
}

async function attendanceReport() {
  const { getAttendanceBoard } = await import("@/server/attendance/queries");
  const [board, summary] = await Promise.all([getAttendanceBoard({}), getAttendanceSummary({})]);

  return {
    title: "Attendance",
    subtitle: `${summary.in} in, ${summary.out} out, ${summary.onLeave} on leave`,
    columns: [
      { key: "code", label: "Code" },
      { key: "fullName", label: "Resident" },
      { key: "room", label: "Room" },
      { key: "state", label: "State" },
      { key: "sinceText", label: "Since" },
      { key: "movementsToday", label: "Today", numeric: true },
    ],
    rows: board.map((r) => ({
      ...r,
      room: r.roomNumber ? `${r.roomNumber} · ${r.bedLabel}` : "—",
      sinceText: r.since ? new Date(r.since).toISOString().slice(0, 16).replace("T", " ") : "—",
    })),
    totals: [
      { label: "In house", value: summary.in },
      { label: "Out", value: summary.out },
      { label: "On leave", value: summary.onLeave },
      { label: "Overdue returns", value: summary.overdue },
    ],
  };
}

async function leaveReport(start, end) {
  const leaves = await listLeaveRequests({});
  const rows = leaves
    .filter((l) => {
      if (!start && !end) return true;
      const from = new Date(l.fromDate);
      return (!start || from >= start) && (!end || from <= end);
    })
    .map((l) => ({
      code: l.code,
      residentName: l.residentName,
      residentCode: l.residentCode,
      fromDate: iso(l.fromDate),
      toDate: iso(l.toDate),
      days: l.days,
      status: l.status,
      overdue: l.overdue ? "Yes" : "No",
      reason: l.reason,
    }));

  return {
    title: "Leave",
    subtitle: `${rows.length} leave record${rows.length === 1 ? "" : "s"}`,
    columns: [
      { key: "code", label: "Code" },
      { key: "residentName", label: "Resident" },
      { key: "fromDate", label: "From" },
      { key: "toDate", label: "To" },
      { key: "days", label: "Days", numeric: true },
      { key: "status", label: "Status" },
      { key: "overdue", label: "Overdue" },
      { key: "reason", label: "Reason" },
    ],
    rows,
    totals: [
      { label: "Requests", value: rows.length },
      { label: "Days taken", value: rows.reduce((t, r) => t + r.days, 0) },
      { label: "Overdue returns", value: rows.filter((r) => r.overdue === "Yes").length },
    ],
  };
}

/* --------------------------------------------------------------------------
   Money
   -------------------------------------------------------------------------- */

async function rentExpectedReport() {
  const stays = await db.stay.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
    include: {
      resident: { select: { code: true, fullName: true } },
      bedAssignments: {
        where: { status: "ACTIVE" },
        include: { bed: { include: { room: { select: { number: true } } } } },
      },
      mealSubscriptions: { where: { status: "ACTIVE" }, include: { mealPlan: { select: { name: true } } } },
    },
    orderBy: { code: "asc" },
  });

  const rows = stays.map((s) => {
    const meals = s.mealSubscriptions.reduce((t, m) => add(t, String(m.monthlyCharge)), ZERO);
    return {
      code: s.resident.code,
      fullName: s.resident.fullName,
      room: s.bedAssignments[0] ? `${s.bedAssignments[0].bed.room.number} · ${s.bedAssignments[0].bed.label}` : "—",
      rent: String(s.monthlyRent),
      meals,
      mealPlan: s.mealSubscriptions[0]?.mealPlan.name ?? "—",
      total: add(String(s.monthlyRent), meals),
      billingDay: s.billingDay,
    };
  });

  return {
    title: "Rent expected",
    subtitle: "Contracted monthly income across open stays",
    columns: [
      { key: "code", label: "Code" },
      { key: "fullName", label: "Resident" },
      { key: "room", label: "Room / bed" },
      { key: "rent", label: "Rent", money: true },
      { key: "mealPlan", label: "Meal plan" },
      { key: "meals", label: "Meals", money: true },
      { key: "total", label: "Monthly", money: true },
      { key: "billingDay", label: "Due day", numeric: true },
    ],
    rows,
    totals: [
      { label: "Open stays", value: rows.length },
      { label: "Rent", value: rows.length ? sum(rows.map((r) => r.rent)) : ZERO, money: true },
      { label: "Meals", value: rows.length ? sum(rows.map((r) => r.meals)) : ZERO, money: true },
      { label: "Total monthly", value: rows.length ? sum(rows.map((r) => r.total)) : ZERO, money: true },
    ],
  };
}

async function collectionsReport(start, end) {
  const [summary, invoices] = await Promise.all([
    getBillingSummary(start ? { monthStart: start } : {}),
    db.invoice.findMany({
      where: {
        status: { notIn: ["DRAFT", "VOID", "CANCELLED"] },
        ...(start || end ? { issueDate: { gte: start ?? undefined, lte: end ?? undefined } } : {}),
      },
      orderBy: { issueDate: "desc" },
      include: { resident: { select: { code: true, fullName: true } } },
    }),
  ]);

  const rows = invoices.map((i) => ({
    number: i.number,
    issueDate: iso(i.issueDate),
    dueDate: iso(i.dueDate),
    residentName: i.resident?.fullName ?? "—",
    residentCode: i.resident?.code ?? "—",
    grandTotal: String(i.grandTotal),
    amountPaid: String(i.amountPaid),
    balance: String(i.balance),
    status: i.status,
  }));

  return {
    title: "Collections",
    subtitle: `${summary.collectionRate.toFixed(1)}% of invoiced value collected`,
    columns: [
      { key: "number", label: "Invoice" },
      { key: "issueDate", label: "Issued" },
      { key: "dueDate", label: "Due" },
      { key: "residentName", label: "Resident" },
      { key: "grandTotal", label: "Total", money: true },
      { key: "amountPaid", label: "Paid", money: true },
      { key: "balance", label: "Balance", money: true },
      { key: "status", label: "Status" },
    ],
    rows,
    totals: [
      { label: "Invoiced", value: rows.length ? sum(rows.map((r) => r.grandTotal)) : ZERO, money: true },
      { label: "Collected", value: rows.length ? sum(rows.map((r) => r.amountPaid)) : ZERO, money: true },
      { label: "Outstanding", value: rows.length ? sum(rows.map((r) => r.balance)) : ZERO, money: true },
    ],
  };
}

async function overdueReport() {
  const [buckets, defaulters] = await Promise.all([getAgeingBuckets(), listDefaulters()]);

  return {
    title: "Overdue & ageing",
    subtitle: `${defaulters.length} resident${defaulters.length === 1 ? "" : "s"} owing money`,
    columns: [
      { key: "residentCode", label: "Code" },
      { key: "residentName", label: "Resident" },
      { key: "residentPhone", label: "Phone" },
      { key: "residentStatus", label: "Status" },
      { key: "invoiceCount", label: "Invoices", numeric: true },
      { key: "daysOverdue", label: "Days late", numeric: true },
      { key: "outstanding", label: "Owed", money: true },
    ],
    rows: defaulters,
    totals: buckets.map((b) => ({ label: b.label, value: b.amount, money: true })),
  };
}

async function paymentsReport(start, end) {
  const payments = await db.payment.findMany({
    where: { ...(start || end ? { paidAt: { gte: start ?? undefined, lte: end ?? undefined } } : {}) },
    orderBy: { paidAt: "desc" },
    include: {
      resident: { select: { code: true, fullName: true } },
      receivedBy: { select: { fullName: true } },
      allocations: { select: { invoice: { select: { number: true } } } },
    },
  });

  const rows = payments.map((p) => ({
    receiptNumber: p.receiptNumber,
    paidAt: iso(p.paidAt),
    residentName: p.resident?.fullName ?? "—",
    direction: p.direction,
    mode: p.mode,
    amount: String(p.amount),
    unallocated: String(p.unallocatedAmount),
    appliedTo: p.allocations.map((a) => a.invoice.number).join(", ") || "—",
    status: p.status,
    receivedBy: p.receivedBy?.fullName ?? "—",
  }));

  const completed = rows.filter((r) => r.status === "COMPLETED");

  return {
    title: "Payment history",
    subtitle: `${rows.length} receipt${rows.length === 1 ? "" : "s"}`,
    columns: [
      { key: "receiptNumber", label: "Receipt" },
      { key: "paidAt", label: "Date" },
      { key: "residentName", label: "Resident" },
      { key: "direction", label: "Direction" },
      { key: "mode", label: "Method" },
      { key: "amount", label: "Amount", money: true },
      { key: "appliedTo", label: "Applied to" },
      { key: "status", label: "Status" },
      { key: "receivedBy", label: "By" },
    ],
    rows,
    totals: [
      {
        label: "Received",
        value: completed.filter((r) => r.direction === "INBOUND").reduce((t, r) => add(t, r.amount), ZERO),
        money: true,
      },
      {
        label: "Refunded",
        value: completed.filter((r) => r.direction === "OUTBOUND").reduce((t, r) => add(t, r.amount), ZERO),
        money: true,
      },
      { label: "Reversed", value: rows.filter((r) => r.status === "REVERSED").length },
    ],
  };
}

async function expensesReport(start, end) {
  const [expenses, summary] = await Promise.all([
    db.expense.findMany({
      where: { ...(start || end ? { expenseDate: { gte: start ?? undefined, lte: end ?? undefined } } : {}) },
      orderBy: { expenseDate: "desc" },
      include: { vendor: { select: { name: true } }, approvedBy: { select: { fullName: true } } },
    }),
    getExpenseSummary({ from: start, to: end }),
  ]);

  const rows = expenses.map((e) => ({
    code: e.code,
    expenseDate: iso(e.expenseDate),
    category: e.category,
    description: e.description,
    vendorName: e.vendor?.name ?? "—",
    amount: String(e.amount),
    taxAmount: String(e.taxAmount),
    totalAmount: String(e.totalAmount),
    status: e.status,
    paidAt: e.paidAt ? iso(e.paidAt) : "—",
  }));

  return {
    title: "Expenses",
    subtitle: `${rows.length} expense${rows.length === 1 ? "" : "s"}`,
    columns: [
      { key: "code", label: "Code" },
      { key: "expenseDate", label: "Date" },
      { key: "category", label: "Category" },
      { key: "description", label: "Description" },
      { key: "vendorName", label: "Vendor" },
      { key: "amount", label: "Net", money: true },
      { key: "taxAmount", label: "VAT", money: true },
      { key: "totalAmount", label: "Total", money: true },
      { key: "status", label: "Status" },
    ],
    rows,
    totals: [
      { label: "Total", value: summary.total, money: true },
      { label: "Approved, unpaid", value: summary.unpaid, money: true },
      ...summary.byCategory.slice(0, 3).map((c) => ({ label: c.category, value: c.amount, money: true })),
    ],
  };
}

async function vendorsReport() {
  const vendors = await listVendors();
  return {
    title: "Vendor balances",
    subtitle: `${vendors.filter((v) => Number(v.outstanding) > 0).length} with balances owing`,
    columns: [
      { key: "code", label: "Code" },
      { key: "name", label: "Vendor" },
      { key: "category", label: "Category" },
      { key: "panNo", label: "PAN" },
      { key: "creditDays", label: "Credit days", numeric: true },
      { key: "expenseCount", label: "Expenses", numeric: true },
      { key: "orderCount", label: "Orders", numeric: true },
      { key: "outstanding", label: "Owed", money: true },
    ],
    rows: vendors,
    totals: [
      { label: "Vendors", value: vendors.length },
      { label: "Total owed", value: vendors.length ? sum(vendors.map((v) => v.outstanding)) : ZERO, money: true },
    ],
  };
}

/* --------------------------------------------------------------------------
   Operations
   -------------------------------------------------------------------------- */

async function inventoryReport() {
  const [stock, summary] = await Promise.all([listStock({}), getInventorySummary()]);
  return {
    title: "Inventory",
    subtitle: `${stock.length} stock items, ${summary.assets.total} tracked assets`,
    columns: [
      { key: "code", label: "Code" },
      { key: "name", label: "Item" },
      { key: "category", label: "Category" },
      { key: "quantityOnHand", label: "On hand", numeric: true },
      { key: "unit", label: "Unit" },
      { key: "reorderLevel", label: "Reorder at", numeric: true },
      { key: "lastUnitCost", label: "Last cost", money: true },
      { key: "movementCount", label: "Movements", numeric: true },
    ],
    rows: stock,
    totals: [
      { label: "Stock items", value: stock.length },
      { label: "Below reorder", value: summary.lowStock },
      { label: "Stock value", value: summary.stockValue, money: true },
      { label: "Assets allocated", value: summary.assets.allocated },
    ],
  };
}

async function damagedAssetsReport() {
  const [damage, assets] = await Promise.all([listDamageReports({}), listAssets({})]);
  const rows = damage.map((d) => ({
    code: d.code,
    assetCode: d.assetCode,
    assetName: d.assetName,
    severity: d.severity,
    resolution: d.resolution,
    reportedAt: iso(d.reportedAt),
    residentName: d.residentName ?? "—",
    estimatedCost: d.estimatedCost ?? "0.00",
    chargedAmount: d.chargedAmount ?? "0.00",
    assetStatus: d.assetStatus,
  }));

  return {
    title: "Damaged assets",
    subtitle: `${rows.filter((r) => r.resolution === "PENDING").length} awaiting a decision`,
    columns: [
      { key: "code", label: "Report" },
      { key: "assetCode", label: "Asset" },
      { key: "assetName", label: "Item" },
      { key: "severity", label: "Severity" },
      { key: "reportedAt", label: "Reported" },
      { key: "residentName", label: "Responsible" },
      { key: "estimatedCost", label: "Estimated", money: true },
      { key: "chargedAmount", label: "Charged", money: true },
      { key: "resolution", label: "Decision" },
    ],
    rows,
    totals: [
      { label: "Reports", value: rows.length },
      { label: "Written off", value: assets.filter((a) => a.status === "WRITTEN_OFF").length },
      { label: "Charged to residents", value: rows.length ? sum(rows.map((r) => r.chargedAmount)) : ZERO, money: true },
    ],
  };
}

async function complaintsReport() {
  const complaints = await listComplaints({});
  const rows = complaints.map((c) => ({
    code: c.code,
    title: c.title,
    category: c.category,
    priority: c.priority,
    residentName: c.residentName ?? "—",
    roomNumber: c.roomNumber ?? "—",
    status: c.status,
    ageDays: c.ageDays,
    assignedToName: c.assignedToName ?? "—",
    cost: c.cost ?? "0.00",
  }));

  return {
    title: "Complaints",
    subtitle: `${rows.filter((r) => !["CLOSED", "CANCELLED"].includes(r.status)).length} still open`,
    columns: [
      { key: "code", label: "Code" },
      { key: "title", label: "Complaint" },
      { key: "category", label: "Category" },
      { key: "priority", label: "Priority" },
      { key: "residentName", label: "From" },
      { key: "roomNumber", label: "Room" },
      { key: "assignedToName", label: "Assigned" },
      { key: "ageDays", label: "Age (days)", numeric: true },
      { key: "status", label: "Status" },
    ],
    rows,
    totals: [
      { label: "Total", value: rows.length },
      { label: "Open", value: rows.filter((r) => !["CLOSED", "CANCELLED"].includes(r.status)).length },
      { label: "Cost of fixes", value: rows.length ? sum(rows.map((r) => r.cost)) : ZERO, money: true },
    ],
  };
}

async function maintenanceReport() {
  const requests = await listMaintenance({});
  const rows = requests.map((m) => ({
    code: m.code,
    title: m.title,
    origin: m.origin,
    priority: m.priority,
    roomNumber: m.roomNumber ?? "—",
    assignedToName: m.assignedToName ?? "—",
    scheduledFor: m.scheduledFor ? iso(m.scheduledFor) : "—",
    status: m.status,
    estimatedCost: m.estimatedCost ?? "0.00",
    actualCost: m.actualCost ?? "0.00",
  }));

  return {
    title: "Maintenance",
    subtitle: `${rows.filter((r) => !["COMPLETED", "CANCELLED"].includes(r.status)).length} open jobs`,
    columns: [
      { key: "code", label: "Code" },
      { key: "title", label: "Job" },
      { key: "origin", label: "Source" },
      { key: "roomNumber", label: "Room" },
      { key: "assignedToName", label: "Assigned" },
      { key: "scheduledFor", label: "Scheduled" },
      { key: "estimatedCost", label: "Estimated", money: true },
      { key: "actualCost", label: "Actual", money: true },
      { key: "status", label: "Status" },
    ],
    rows,
    totals: [
      { label: "Jobs", value: rows.length },
      { label: "Estimated", value: rows.length ? sum(rows.map((r) => r.estimatedCost)) : ZERO, money: true },
      { label: "Actual spend", value: rows.length ? sum(rows.map((r) => r.actualCost)) : ZERO, money: true },
    ],
  };
}

async function mealCountsReport() {
  const counts = await getMealCounts({});
  return {
    title: "Meal counts",
    subtitle: `${counts.totalSubscribers} subscribers, ${counts.awayToday} away today`,
    columns: [
      { key: "mealType", label: "Sitting" },
      { key: "subscribed", label: "Subscribed", numeric: true },
      { key: "onLeave", label: "On leave", numeric: true },
      { key: "expected", label: "Expected", numeric: true },
      { key: "servedText", label: "Served" },
      { key: "varianceText", label: "Variance" },
      { key: "menu", label: "Menu" },
    ],
    rows: counts.counts.map((c) => ({
      ...c,
      servedText: c.served == null ? "—" : String(c.served),
      varianceText: c.variance == null ? "—" : c.variance > 0 ? `+${c.variance}` : String(c.variance),
      menu: c.menuItems.join(", ") || "—",
    })),
    totals: [
      { label: "Subscribers", value: counts.totalSubscribers },
      { label: "Plates expected", value: counts.counts.reduce((t, c) => t + c.expected, 0) },
      { label: "Away", value: counts.awayToday },
    ],
  };
}

async function staffReport() {
  const staff = await db.staff.findMany({
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    include: { _count: { select: { shifts: true, leaves: true, payrolls: true } } },
  });

  const rows = staff.map((s) => ({
    code: s.code,
    fullName: s.fullName,
    designation: s.designation,
    department: s.department ?? "—",
    phone: s.phone,
    joinedOn: iso(s.joinedOn),
    monthlySalary: String(s.monthlySalary),
    status: s.status,
    shifts: s._count.shifts,
    leaves: s._count.leaves,
  }));

  return {
    title: "Staff",
    subtitle: `${rows.filter((r) => r.status === "ACTIVE").length} active`,
    columns: [
      { key: "code", label: "Code" },
      { key: "fullName", label: "Name" },
      { key: "designation", label: "Role" },
      { key: "department", label: "Department" },
      { key: "phone", label: "Phone" },
      { key: "joinedOn", label: "Joined" },
      { key: "monthlySalary", label: "Salary", money: true },
      { key: "status", label: "Status" },
    ],
    rows,
    totals: [
      { label: "Staff", value: rows.length },
      { label: "Active", value: rows.filter((r) => r.status === "ACTIVE").length },
      { label: "Monthly payroll", value: rows.length ? sum(rows.map((r) => r.monthlySalary)) : ZERO, money: true },
    ],
  };
}
