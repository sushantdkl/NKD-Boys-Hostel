/* ==========================================================================
   FINANCE — invoices, payments, expenses, ledger, vendors, ageing.

   Money model
   -----------
   · Room rent is VAT-exempt (residential letting). Services — mess, laundry,
     utility share, POS — carry 13% VAT, Nepal's standard rate.
   · A resident's outstanding balance is allocated newest-invoice-first, so
     `sum(invoices.balance)` always reconciles with `sum(residents.balance)`.
   · No raw card numbers exist anywhere in this file. Card payments store a
     gateway token plus the last four digits only — the same shape the
     production build persists after Stripe/Braintree tokenisation.

   Everything is derived deterministically from the seeded helpers in
   lib/format.js — no Math.random(), no Date.now() — so the server and client
   renders are byte-identical and hydration never mismatches.
   ========================================================================== */

import { TODAY, FISCAL_YEAR, addDays, addMonths, daysBetween, fmtMonth, pick, seededInt, sum } from "@/lib/format";
import { residents, guests, staff } from "@/lib/data/people";
import { beds, inventory, roomTypeById } from "@/lib/data/rooms";

export const VAT_RATE = 13;

/* ---- Billing periods ----------------------------------------------------
   Three cycles: two closed, one open. Newest first. */
export const billMonths = [0, 1, 2].map((back) => {
  const iso = addMonths(TODAY, -back);
  const key = iso.slice(0, 7);
  return {
    key,
    label: fmtMonth(`${key}-01`),
    start: `${key}-01`,
    dueDate: `${key}-07`,
    open: back === 0,
  };
});

export const currentPeriod = billMonths[0];

/* Fixed service rates, mirrored by the tax & billing settings screen. */
export const serviceRates = {
  mess: 4500,
  laundry: 600,
  waterShare: 150,
  wifi: 0,
  lateFeePerWeek: 250,
};

const EXTRA_LINES = [
  { label: "Guest night charge", amount: 850 },
  { label: "Locker rental", amount: 300 },
  { label: "Printing & stationery", amount: 180 },
  { label: "Cycle stand", amount: 200 },
];

function buildLines(resident, seed) {
  const lines = [
    { label: `Room rent · ${resident.typeName} · Bed ${resident.bedLabel.replace("Bed ", "")}`, qty: 1, rate: resident.monthlyRent, amount: resident.monthlyRent, vatable: false },
  ];
  if (resident.messOpted) {
    lines.push({ label: "Mess — 3 meals/day", qty: 1, rate: serviceRates.mess, amount: serviceRates.mess, vatable: true });
  }
  const units = seededInt(`el${seed}`, 18, 62);
  lines.push({ label: `Electricity share · ${units} units`, qty: units, rate: 14, amount: units * 14, vatable: true });
  lines.push({ label: "Water & waste share", qty: 1, rate: serviceRates.waterShare, amount: serviceRates.waterShare, vatable: true });

  if (seededInt(`ld${seed}`, 0, 9) > 5) {
    const pieces = seededInt(`lp${seed}`, 4, 14);
    lines.push({ label: `Laundry · ${pieces} pieces`, qty: pieces, rate: 45, amount: pieces * 45, vatable: true });
  }
  if (seededInt(`ex${seed}`, 0, 9) > 7) {
    const extra = pick(EXTRA_LINES, `xt${seed}`);
    lines.push({ label: extra.label, qty: 1, rate: extra.amount, amount: extra.amount, vatable: true });
  }
  return lines;
}

/* ---- Invoices -----------------------------------------------------------
   One invoice per resident per period. Built oldest-first for stable numbering,
   then the outstanding balance is allocated newest-first. */
const draft = [];
let seq = 0;

[...billMonths].reverse().forEach((period) => {
  residents.forEach((resident) => {
    const seed = `${resident.id}${period.key}`;
    const lineItems = buildLines(resident, seed);
    const subtotal = sum(lineItems, (l) => l.amount);
    const vatBase = sum(lineItems.filter((l) => l.vatable), (l) => l.amount);
    const vat = Math.round((vatBase * VAT_RATE) / 100);
    const discount = resident.tags.includes("Mess committee") ? 500 : 0;
    const total = subtotal + vat - discount;
    seq += 1;
    draft.push({
      id: `INV-2083-${String(seq).padStart(4, "0")}`,
      residentId: resident.id,
      residentName: resident.name,
      roomNumber: resident.roomNumber,
      bedId: resident.bedId,
      floor: resident.floor,
      period: period.key,
      periodLabel: period.label,
      issueDate: period.start,
      dueDate: period.dueDate,
      lineItems,
      subtotal,
      vatBase,
      vat,
      discount,
      total,
    });
  });
});

/* Allocate each resident's outstanding balance newest invoice first. */
const owed = Object.fromEntries(residents.map((r) => [r.id, r.balance]));

export const invoices = [...draft]
  .sort((a, b) => (a.period < b.period ? 1 : a.period > b.period ? -1 : a.id.localeCompare(b.id)))
  .map((inv) => {
    const remaining = owed[inv.residentId] ?? 0;
    const balance = Math.min(remaining, inv.total);
    owed[inv.residentId] = remaining - balance;
    const paid = inv.total - balance;
    const overdue = balance > 0 && inv.dueDate < TODAY;
    return {
      ...inv,
      paid,
      balance,
      status: balance === 0 ? "paid" : paid > 0 ? "partial" : overdue ? "overdue" : "pending",
      daysOverdue: overdue ? daysBetween(inv.dueDate, TODAY) : 0,
      method: balance === 0 ? pick(["eSewa", "Khalti", "Bank Transfer", "Cash"], inv.id) : null,
    };
  });

export const invoiceById = Object.fromEntries(invoices.map((i) => [i.id, i]));
export const invoicesByResident = invoices.reduce((acc, inv) => {
  (acc[inv.residentId] ||= []).push(inv);
  return acc;
}, {});

export const pendingInvoices = invoices.filter((i) => i.balance > 0);
export const paidInvoices = invoices.filter((i) => i.balance === 0);
export const overdueInvoices = invoices.filter((i) => i.status === "overdue" || (i.status === "partial" && i.dueDate < TODAY));

export const invoiceStatusTone = { paid: "ok", partial: "info", pending: "warn", overdue: "bad" };

/* ---- Short-stay guest folios ------------------------------------------- */
export const guestFolios = guests.map((guest, i) => {
  const roomCharge = guest.nightlyRate * guest.nights;
  const extras = seededInt(`gx${guest.id}`, 0, 3) * 250;
  const vat = Math.round(((roomCharge + extras) * VAT_RATE) / 100);
  const total = roomCharge + extras + vat;
  const paid = total - guest.balance;
  return {
    id: `FOL-${String(i + 1).padStart(4, "0")}`,
    guestId: guest.id,
    guestName: guest.name,
    bedId: guest.bedId,
    roomNumber: guest.roomNumber,
    channel: guest.channel,
    arrivalDate: guest.arrivalDate,
    departureDate: guest.departureDate,
    nights: guest.nights,
    nightlyRate: guest.nightlyRate,
    roomCharge,
    extras,
    vat,
    total,
    paid,
    balance: guest.balance,
    status: guest.balance === 0 ? "paid" : "pending",
    /* OTA bookings are collected by the channel and remitted net of commission */
    commissionPct: guest.channel === "Direct" ? 0 : guest.channel === "Hostelworld" ? 12 : 15,
  };
});

guestFolios.forEach((f) => {
  f.commission = Math.round((f.roomCharge * f.commissionPct) / 100);
  f.netToProperty = f.total - f.commission;
});

/* ---- Payments ----------------------------------------------------------
   PCI note: card rows carry a gateway token and last-4 only. There is no
   field anywhere in this dataset capable of holding a full card number. */
const METHODS = [
  { name: "eSewa", tone: "ok", icon: "fa-wallet", kind: "wallet" },
  { name: "Khalti", tone: "violet", icon: "fa-wallet", kind: "wallet" },
  { name: "Bank Transfer", tone: "info", icon: "fa-building-columns", kind: "bank" },
  { name: "Cash", tone: "warn", icon: "fa-money-bill-wave", kind: "cash" },
  { name: "Card", tone: "slate", icon: "fa-credit-card", kind: "card" },
];

export const paymentMethods = METHODS;

const CASHIERS = staff.filter((s) => ["Finance", "Administration", "Operations"].includes(s.dept));

let paySeq = 0;
export const payments = invoices
  .filter((inv) => inv.paid > 0)
  .map((inv) => {
    paySeq += 1;
    const method = pick(METHODS, `pm${inv.id}`);
    const cashier = pick(CASHIERS, `cs${inv.id}`);
    const date = inv.status === "paid" ? addDays(inv.dueDate, seededInt(`pd${inv.id}`, -4, 6)) : addDays(inv.dueDate, seededInt(`pd${inv.id}`, 1, 12));
    return {
      id: `PAY-${String(paySeq).padStart(4, "0")}`,
      invoiceId: inv.id,
      residentId: inv.residentId,
      residentName: inv.residentName,
      roomNumber: inv.roomNumber,
      date: date > TODAY ? TODAY : date,
      amount: inv.paid,
      method: method.name,
      methodKind: method.kind,
      /* wallet / bank give a transaction id; card gives a vault token + last4 */
      reference:
        method.kind === "card"
          ? `tok_${String(seededInt(`tk${inv.id}`, 100000, 999999))}xq`
          : method.kind === "cash"
            ? `RCPT-${String(seededInt(`rc${inv.id}`, 10000, 99999))}`
            : `TXN${seededInt(`tx${inv.id}`, 10000000, 99999999)}`,
      cardLast4: method.kind === "card" ? String(seededInt(`l4${inv.id}`, 1000, 9999)) : null,
      tokenized: method.kind === "card",
      receivedBy: cashier.name,
      receivedById: cashier.id,
      period: inv.periodLabel,
      status: "settled",
      note: inv.status === "partial" ? "Part payment against dues" : "",
    };
  })
  .sort((a, b) => b.date.localeCompare(a.date));

export const paymentById = Object.fromEntries(payments.map((p) => [p.id, p]));

export const recentPayments = payments.slice(0, 12);

export const paymentMethodSplit = METHODS.map((m) => {
  const rows = payments.filter((p) => p.method === m.name);
  return { method: m.name, tone: m.tone, icon: m.icon, count: rows.length, amount: sum(rows, (r) => r.amount) };
}).sort((a, b) => b.amount - a.amount);

/* ---- Expenses ---------------------------------------------------------- */
export const expenseCategories = [
  { id: "kitchen", label: "Kitchen & Groceries", icon: "fa-carrot", tone: "green" },
  { id: "salary", label: "Salaries & Wages", icon: "fa-user-tie", tone: "blue" },
  { id: "utilities", label: "Utilities", icon: "fa-bolt", tone: "amber" },
  { id: "maintenance", label: "Repairs & Maintenance", icon: "fa-screwdriver-wrench", tone: "purple" },
  { id: "supplies", label: "Housekeeping Supplies", icon: "fa-spray-can-sparkles", tone: "blue" },
  { id: "rent", label: "Building Rent", icon: "fa-building", tone: "red" },
  { id: "admin", label: "Office & Admin", icon: "fa-folder-open", tone: "slate" },
];

const EXPENSE_SEED = [
  ["kitchen", "Baneshwor Kirana Store", "Monthly rice, dal, oil and spices", 68400, 4],
  ["kitchen", "Kalimati Vegetable Market", "Vegetables — week 3", 14200, 2],
  ["kitchen", "Nepal Dairy Supply", "Milk and curd supply", 22600, 6],
  ["salary", "Payroll — 11 staff", "Shrawan salary disbursement", 279000, 5],
  ["utilities", "Nepal Electricity Authority", "Electricity bill · 4 meters", 41800, 8],
  ["utilities", "KUKL Water Supply", "Water tariff + tanker top-up", 12500, 9],
  ["utilities", "WorldLink Communications", "300 Mbps dedicated line", 8500, 3],
  ["maintenance", "Prakash Plumbing Works", "Geyser repair · rooms 205, 301", 6800, 7],
  ["maintenance", "Everest Electricals", "Inverter battery replacement", 34500, 12],
  ["supplies", "CleanPro Supplies", "Detergent, phenyl, mops", 9700, 10],
  ["supplies", "Himal Hardware", "Bulbs, taps, door handles", 5400, 14],
  ["rent", "Property Lease — Naya Baneshwor", "Building rent · Shrawan", 185000, 5],
  ["admin", "Sajilo Accounting Pvt. Ltd.", "Bookkeeping retainer", 8000, 11],
  ["admin", "Kathmandu Metropolitan City", "Waste management fee", 3200, 16],
  ["kitchen", "Baneshwor Gas Depot", "LPG cylinders × 6", 12600, 13],
  ["maintenance", "Sunrise Pest Control", "Quarterly pest treatment", 7500, 18],
];

export const expenses = EXPENSE_SEED.map(([category, vendor, description, amount, daysAgo], i) => {
  const cat = expenseCategories.find((c) => c.id === category);
  const method = pick(METHODS.filter((m) => m.kind !== "card"), `em${i}`);
  const payer = pick(CASHIERS, `ep${i}`);
  return {
    id: `EXP-${String(i + 1).padStart(4, "0")}`,
    date: addDays(TODAY, -daysAgo),
    category,
    categoryLabel: cat.label,
    categoryIcon: cat.icon,
    categoryTone: cat.tone,
    vendor,
    description,
    amount,
    method: method.name,
    paidBy: payer.name,
    paidById: payer.id,
    billNo: `BL-${seededInt(`bn${i}`, 10000, 99999)}`,
    vatable: !["salary", "rent"].includes(category),
    vatAmount: ["salary", "rent"].includes(category) ? 0 : Math.round((amount * VAT_RATE) / (100 + VAT_RATE)),
    status: daysAgo > 2 ? "paid" : "pending",
    approvedBy: amount > 50000 ? "Rojina Gautam" : payer.name,
  };
}).sort((a, b) => b.date.localeCompare(a.date));

export const expensesByCategory = expenseCategories
  .map((cat) => {
    const rows = expenses.filter((e) => e.category === cat.id);
    return { ...cat, count: rows.length, amount: sum(rows, (r) => r.amount) };
  })
  .filter((c) => c.count > 0)
  .sort((a, b) => b.amount - a.amount);

/* ---- Vendors ----------------------------------------------------------- */
const VENDOR_SEED = [
  ["Baneshwor Kirana Store", "Groceries", "Nabin Shrestha", "9841002211", "601987321", 18400, 4, "2022-05-01"],
  ["Kalimati Vegetable Market", "Vegetables", "Sabita Devi", "9807334455", "602114577", 4200, 4, "2022-05-01"],
  ["Nepal Dairy Supply", "Dairy", "Ramesh Adhikari", "9851667788", "603221190", 0, 5, "2022-06-12"],
  ["Nepal Electricity Authority", "Utilities", "NEA Baneshwor Office", "01-4478821", "600000001", 41800, 0, "2022-04-01"],
  ["KUKL Water Supply", "Utilities", "KUKL Branch", "01-4265678", "600000002", 0, 0, "2022-04-01"],
  ["WorldLink Communications", "Internet", "Corporate Desk", "01-5970111", "604887123", 0, 4, "2023-02-18"],
  ["CleanPro Supplies", "Housekeeping", "Deepak Karki", "9803556677", "605331209", 9700, 5, "2023-03-02"],
  ["Himal Hardware", "Hardware", "Bishal Gurung", "9861223311", "606771456", 2100, 4, "2023-04-20"],
  ["Everest Electricals", "Electrical", "Sanjay Lama", "9845998877", "607009812", 0, 5, "2024-01-09"],
  ["Prakash Plumbing Works", "Plumbing", "Prakash Chaudhary", "9812334466", "608123774", 3400, 3, "2024-02-14"],
  ["Baneshwor Gas Depot", "LPG", "Sunil Basnet", "9808112299", "609445120", 0, 4, "2022-07-30"],
  ["Woodcraft Furniture Udyog", "Furniture", "Mahesh Tamang", "9857001144", "610882330", 46000, 5, "2022-04-10"],
  ["Sunrise Pest Control", "Facility", "Anil Rana", "9823778899", "611220458", 0, 4, "2023-08-01"],
  ["Sajilo Accounting Pvt. Ltd.", "Professional", "CA Nirajan Joshi", "9841889977", "612334091", 8000, 5, "2022-04-05"],
];

export const vendors = VENDOR_SEED.map(([name, category, contact, phone, panNo, outstanding, rating, since], i) => ({
  id: `VND-${String(i + 1).padStart(2, "0")}`,
  name,
  category,
  contact,
  phone,
  email: `${name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@vendor.np`,
  panNo,
  outstanding,
  rating,
  since,
  paymentTerms: outstanding > 0 ? pick(["Net 15", "Net 30", "Net 7"], `pt${i}`) : "On delivery",
  totalBilled: outstanding + seededInt(`tb${i}`, 40000, 640000),
  ordersPlaced: seededInt(`op${i}`, 3, 48),
  status: name === "Sunrise Pest Control" ? "inactive" : "active",
  lastOrderDate: addDays(TODAY, -seededInt(`lo${i}`, 2, 60)),
}));

export const vendorById = Object.fromEntries(vendors.map((v) => [v.id, v]));
export const vendorsWithDues = vendors.filter((v) => v.outstanding > 0).sort((a, b) => b.outstanding - a.outstanding);

/* ---- Ledger (credit / debit) ------------------------------------------ */
const creditRaw = [
  ...payments.map((p) => ({
    date: p.date,
    head: "Rent & Services",
    party: p.residentName,
    partyRef: p.residentId,
    description: `${p.period} invoice · ${p.method}`,
    amount: p.amount,
    ref: p.id,
    method: p.method,
  })),
  ...guestFolios
    .filter((f) => f.paid > 0)
    .map((f) => ({
      date: f.arrivalDate,
      head: "Short-stay",
      party: f.guestName,
      partyRef: f.guestId,
      description: `${f.nights}-night dorm stay · ${f.channel}`,
      amount: f.paid,
      ref: f.id,
      method: f.channel === "Direct" ? "Cash" : "Channel remittance",
    })),
  {
    date: addDays(TODAY, -6),
    head: "Deposit",
    party: "New admissions (3)",
    partyRef: null,
    description: "Security deposits collected",
    amount: 48500,
    ref: "DEP-0031",
    method: "Bank Transfer",
  },
  {
    date: addDays(TODAY, -11),
    head: "Other income",
    party: "Vending & POS",
    partyRef: null,
    description: "Snack counter and stationery sales",
    amount: 9350,
    ref: "POS-0442",
    method: "Cash",
  },
];

const debitRaw = expenses.map((e) => ({
  date: e.date,
  head: e.categoryLabel,
  party: e.vendor,
  partyRef: null,
  description: e.description,
  amount: e.amount,
  ref: e.id,
  method: e.method,
}));

export const creditEntries = creditRaw
  .sort((a, b) => b.date.localeCompare(a.date))
  .map((e, i) => ({ ...e, id: `CR-${String(i + 1).padStart(4, "0")}`, type: "credit" }));

export const debitEntries = debitRaw
  .sort((a, b) => b.date.localeCompare(a.date))
  .map((e, i) => ({ ...e, id: `DR-${String(i + 1).padStart(4, "0")}`, type: "debit" }));

/** Combined running ledger, newest first, with a running balance. */
export const ledger = (() => {
  const rows = [...creditEntries, ...debitEntries].sort((a, b) => a.date.localeCompare(b.date));
  let running = 0;
  const withBalance = rows.map((row) => {
    running += row.type === "credit" ? row.amount : -row.amount;
    return { ...row, runningBalance: running };
  });
  return withBalance.reverse();
})();

export const totalCredit = sum(creditEntries, (e) => e.amount);
export const totalDebit = sum(debitEntries, (e) => e.amount);

/* ---- Overdue ageing --------------------------------------------------- */
const AGEING_DEFS = [
  { label: "Current", min: -9999, max: 0, tone: "ok" },
  { label: "1–30 days", min: 1, max: 30, tone: "warn" },
  { label: "31–60 days", min: 31, max: 60, tone: "amber" },
  { label: "61–90 days", min: 61, max: 90, tone: "bad" },
  { label: "90+ days", min: 91, max: 99999, tone: "bad" },
];

export const ageingBuckets = AGEING_DEFS.map((def) => {
  const rows = pendingInvoices.filter((inv) => {
    const age = inv.dueDate < TODAY ? daysBetween(inv.dueDate, TODAY) : 0;
    return age >= def.min && age <= def.max;
  });
  return { ...def, count: rows.length, amount: sum(rows, (r) => r.balance), invoices: rows };
}).filter((b) => b.count > 0 || b.label === "Current");

/** Residents ranked by what they owe — the collections worklist. */
export const defaulters = residents
  .filter((r) => r.balance > 0)
  .map((r) => {
    const own = invoices.filter((i) => i.residentId === r.id && i.balance > 0);
    const oldest = own.reduce((acc, i) => (acc && acc.dueDate < i.dueDate ? acc : i), null);
    const age = oldest && oldest.dueDate < TODAY ? daysBetween(oldest.dueDate, TODAY) : 0;
    return {
      id: r.id,
      name: r.name,
      roomNumber: r.roomNumber,
      bedId: r.bedId,
      bedLabel: r.bedLabel,
      phone: r.phone,
      guardianName: r.guardianName,
      guardianPhone: r.guardianPhone,
      balance: r.balance,
      invoiceCount: own.length,
      oldestDue: oldest?.dueDate ?? null,
      daysOverdue: age,
      lateFee: age > 7 ? Math.floor(age / 7) * serviceRates.lateFeePerWeek : 0,
      status: r.status,
      bucket: AGEING_DEFS.find((d) => age >= d.min && age <= d.max)?.label ?? "Current",
      lastPaymentDate: r.lastPaymentDate,
    };
  })
  .sort((a, b) => b.balance - a.balance);

/* ---- Rollups ---------------------------------------------------------- */
const currentInvoices = invoices.filter((i) => i.period === currentPeriod.key);

export const financeSummary = {
  rentRoll: sum(currentInvoices, (i) => i.total),
  billedToDate: sum(invoices, (i) => i.total),
  collected: sum(invoices, (i) => i.paid),
  outstanding: sum(invoices, (i) => i.balance),
  overdueAmount: sum(overdueInvoices, (i) => i.balance),
  overdueCount: overdueInvoices.length,
  defaulterCount: defaulters.length,
  expenses: sum(expenses, (e) => e.amount),
  guestRevenue: sum(guestFolios, (f) => f.netToProperty),
  otaCommission: sum(guestFolios, (f) => f.commission),
  depositsHeld: sum(residents, (r) => r.depositPaid),
  vatCollected: sum(invoices, (i) => i.vat),
  vatPaid: sum(expenses, (e) => e.vatAmount),
  paymentsThisMonth: sum(payments.filter((p) => p.date >= currentPeriod.start), (p) => p.amount),
};

financeSummary.collectionRate = Number(((financeSummary.collected / financeSummary.billedToDate) * 100).toFixed(1));
financeSummary.netPosition = financeSummary.collected + financeSummary.guestRevenue - financeSummary.expenses;
financeSummary.vatPayable = financeSummary.vatCollected - financeSummary.vatPaid;
financeSummary.arpb = Math.round(financeSummary.rentRoll / Math.max(1, inventory.occupiedBeds));

/* ---- Monthly trend ---------------------------------------------------
   Six periods. The three billed months are exact; earlier months are
   back-cast from the current run-rate with a deterministic seasonal shape so
   the trend charts have a believable history. */
const SEASON = [0.88, 0.92, 0.96, 1.0, 0.97, 1.0];

export const revenueByMonth = Array.from({ length: 6 }, (_, idx) => {
  const back = 5 - idx;
  const iso = addMonths(TODAY, -back);
  const key = iso.slice(0, 7);
  const billed = invoices.filter((i) => i.period === key);
  const factor = SEASON[idx];

  if (billed.length) {
    const rent = sum(billed, (i) => sum(i.lineItems.filter((l) => l.label.startsWith("Room rent")), (l) => l.amount));
    const mess = sum(billed, (i) => sum(i.lineItems.filter((l) => l.label.startsWith("Mess")), (l) => l.amount));
    const other = sum(billed, (i) => i.total) - rent - mess;
    const guest = Math.round(sum(guestFolios, (f) => f.netToProperty) * factor);
    const spend = Math.round(sum(expenses, (e) => e.amount) * factor);
    return {
      key,
      month: fmtMonth(`${key}-01`),
      label: fmtMonth(`${key}-01`).split(" ")[0],
      rent,
      mess,
      other,
      guest,
      total: rent + mess + other + guest,
      expenses: spend,
      collected: sum(billed, (i) => i.paid) + guest,
    };
  }

  const baseRent = Math.round(sum(currentInvoices, (i) => sum(i.lineItems.filter((l) => l.label.startsWith("Room rent")), (l) => l.amount)) * factor);
  const baseMess = Math.round(sum(currentInvoices, (i) => sum(i.lineItems.filter((l) => l.label.startsWith("Mess")), (l) => l.amount)) * factor);
  const baseOther = Math.round((sum(currentInvoices, (i) => i.total) - baseRent - baseMess) * factor);
  const guest = Math.round(sum(guestFolios, (f) => f.netToProperty) * factor);
  const total = baseRent + baseMess + Math.max(0, baseOther) + guest;
  return {
    key,
    month: fmtMonth(`${key}-01`),
    label: fmtMonth(`${key}-01`).split(" ")[0],
    rent: baseRent,
    mess: baseMess,
    other: Math.max(0, baseOther),
    guest,
    total,
    expenses: Math.round(sum(expenses, (e) => e.amount) * factor),
    collected: Math.round(total * (0.9 + seededInt(`cm${key}`, 0, 8) / 100)),
  };
});

export const expenseByMonth = revenueByMonth.map((m) => ({ label: m.label, value: m.expenses }));

/* ---- Tax & billing settings ------------------------------------------ */
export const taxSettings = {
  vatRate: VAT_RATE,
  vatRegistered: true,
  panNo: "601234567",
  fiscalYear: FISCAL_YEAR,
  invoicePrefix: "INV-2083-",
  receiptPrefix: "RCPT-",
  nextInvoiceNo: invoices.length + 1,
  billingDay: 1,
  dueDay: 7,
  gracePeriodDays: 7,
  lateFeePerWeek: serviceRates.lateFeePerWeek,
  noticeThreshold: 24000,
  rentVatExempt: true,
  roundingMode: "Nearest rupee",
  currency: "NPR",
  /* Gateways hold tokens only — no card data ever reaches this application. */
  gateways: [
    { id: "esewa", name: "eSewa", mode: "Live", tokenized: true, feePct: 2.0, settlementDays: 1, status: "connected" },
    { id: "khalti", name: "Khalti", mode: "Live", tokenized: true, feePct: 2.2, settlementDays: 1, status: "connected" },
    { id: "fonepay", name: "Fonepay QR", mode: "Live", tokenized: true, feePct: 1.5, settlementDays: 1, status: "connected" },
    { id: "stripe", name: "Stripe (cards)", mode: "Test", tokenized: true, feePct: 2.9, settlementDays: 3, status: "sandbox" },
  ],
};

export const taxSummary = {
  vatCollected: financeSummary.vatCollected,
  vatPaid: financeSummary.vatPaid,
  vatPayable: financeSummary.vatPayable,
  exemptTurnover: sum(invoices, (i) => i.subtotal - i.vatBase),
  taxableTurnover: sum(invoices, (i) => i.vatBase),
  filingDue: `${currentPeriod.key}-25`,
  lastFiled: `${billMonths[1].key}-24`,
};
