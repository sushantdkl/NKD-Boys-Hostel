/* ==========================================================================
   PEOPLE — long-stay residents, short-stay guests, staff, console users, RBAC.
   Residents are bound 1:1 to occupied non-dorm beds; dorm beds carry
   short-stay guests booked direct or through OTA channels.
   ========================================================================== */

import { beds, roomById, roomTypeById } from "@/lib/data/rooms";
import { TODAY, addDays, addMonths, pick, seededInt, initials } from "@/lib/format";

/* ---- Name / place pools (deterministic picks, never random) -------------- */
const FIRST = [
  "Aayush", "Rohan", "Bibek", "Nirajan", "Sandesh", "Prabin", "Sujan", "Kiran", "Dipesh", "Anish",
  "Saurav", "Manish", "Ashish", "Bishal", "Yogesh", "Kushal", "Nabin", "Rajan", "Sagar", "Utsav",
  "Pratik", "Milan", "Suman", "Aakash", "Deepak", "Hari", "Naresh", "Ramesh", "Sujal", "Tilak",
  "Binod", "Gaurav", "Kamal", "Lokesh", "Nischal", "Puskar", "Rabin", "Subash", "Tejendra", "Ujjwal",
  "Amrit", "Bikash", "Chiranjibi", "Dinesh", "Ganesh", "Krishna", "Mahesh", "Niraj", "Om", "Pawan",
];
const LAST = [
  "Sharma", "Pokharel", "Thapa", "Gurung", "Shrestha", "Adhikari", "Bhattarai", "Karki", "Rai", "Magar",
  "Chaudhary", "Yadav", "Basnet", "Khadka", "Lamichhane", "Tamang", "Joshi", "Dahal", "Regmi", "Acharya",
];
const DISTRICTS = [
  "Chitwan", "Butwal", "Pokhara", "Dharan", "Biratnagar", "Nepalgunj", "Hetauda", "Birgunj",
  "Janakpur", "Dhangadhi", "Itahari", "Bharatpur", "Gorkha", "Palpa", "Surkhet", "Baglung",
];
const COLLEGES = [
  "IOE Pulchowk Campus", "Shanker Dev Campus", "Kathmandu BernHardt College", "NCIT Balkumari",
  "Nepal Commerce Campus", "Trinity International College", "St. Xavier's College", "Kathford College",
  "Prime College", "National College of Computer Studies", "Advanced College of Engineering",
  "Nepal Law Campus", "Amrit Science Campus", "Himalaya College of Engineering",
];
const COURSES = [
  "BE Computer", "BE Civil", "BBA", "BBS", "BSc CSIT", "BIM", "MBBS Prep", "CA Foundation",
  "BE Electronics", "BA LLB", "BSc Microbiology", "BCA", "MBS", "CMAT Prep",
];
const BLOOD = ["A+", "B+", "O+", "AB+", "A-", "O-", "B-"];
const RELATIONS = ["Father", "Mother", "Uncle", "Elder Brother", "Guardian"];

/** 10-digit Nepali mobile: 2-digit prefix + 8 deterministic digits. */
function phoneFor(seed, prefix = "98") {
  return `${prefix}${seededInt(seed, 10000000, 99999999)}`;
}

/* ---- Featured residents ------------------------------------------------- */
/* Hand-authored so dashboards, profiles and receipts read like real records. */
const FEATURED = {
  "R101-A": {
    name: "Aayush Sharma",
    college: "IOE Pulchowk Campus",
    course: "BE Computer",
    year: "3rd Year",
    district: "Chitwan",
    joinDate: "2024-07-15",
    balance: 0,
    messOpted: true,
    tags: ["Floor monitor", "Long-stay"],
  },
  "R101-B": {
    name: "Rohan Pokharel",
    college: "Nepal Commerce Campus",
    course: "CA Foundation",
    year: "2nd Year",
    district: "Butwal",
    joinDate: "2024-09-01",
    balance: 0,
    messOpted: true,
    tags: ["Long-stay"],
  },
  "R101-C": {
    name: "Bibek Gurung",
    college: "NCIT Balkumari",
    course: "BSc CSIT",
    year: "1st Year",
    district: "Pokhara",
    joinDate: "2026-06-10",
    balance: 12000,
    messOpted: true,
    tags: ["New admission"],
  },
  "R106-A": {
    name: "Nirajan Bhattarai",
    college: "Shanker Dev Campus",
    course: "MBS",
    year: "Final Year",
    district: "Dharan",
    joinDate: "2023-08-20",
    balance: 0,
    messOpted: false,
    tags: ["Private room", "Senior resident"],
  },
  "R205-A": {
    name: "Sandesh Karki",
    college: "Kathford College",
    course: "BE Civil",
    year: "4th Year",
    district: "Hetauda",
    joinDate: "2023-11-05",
    balance: 4500,
    messOpted: true,
    tags: ["Partial dues"],
  },
  "R205-B": {
    name: "Prabin Adhikari",
    college: "Prime College",
    course: "BIM",
    year: "2nd Year",
    district: "Biratnagar",
    joinDate: "2025-02-18",
    balance: 0,
    messOpted: true,
    tags: [],
  },
  "R203-A": {
    name: "Sujan Shrestha",
    college: "Amrit Science Campus",
    course: "BSc Microbiology",
    year: "3rd Year",
    district: "Janakpur",
    joinDate: "2024-03-12",
    balance: 22500,
    messOpted: true,
    tags: ["Overdue", "Notice served"],
    status: "notice",
  },
  "R301-A": {
    name: "Kiran Thapa",
    college: "Nepal Law Campus",
    course: "BA LLB",
    year: "2nd Year",
    district: "Nepalgunj",
    joinDate: "2025-06-01",
    balance: 0,
    messOpted: true,
    tags: ["Mess committee"],
  },
};

/* ---- Build residents from occupied non-dorm beds ------------------------ */
const occupiedNonDorm = beds.filter((b) => b.isOccupied && b.typeId !== "DORM6");

export const residents = occupiedNonDorm.map((bed, index) => {
  const seed = bed.id;
  const featured = FEATURED[bed.id] || {};
  const room = roomById[bed.roomId];
  const type = roomTypeById[bed.typeId];
  const name = featured.name || `${pick(FIRST, `f${seed}`)} ${pick(LAST, `l${seed}`)}`;
  const joinDate = featured.joinDate || addMonths(TODAY, -seededInt(`j${seed}`, 1, 26));
  const balance = featured.balance ?? pick([0, 0, 0, 0, 2500, 6000, 12000, 24000], `b${seed}`);
  const status = featured.status || (balance >= 24000 ? "notice" : "active");

  return {
    id: `NKD-${String(index + 1).padStart(4, "0")}`,
    name,
    initials: initials(name),
    kind: "resident",
    gender: "Male",
    phone: phoneFor(`p${seed}`),
    guardianPhone: phoneFor(`g${seed}`, "98"),
    guardianName: `${pick(FIRST, `gf${seed}`)} ${name.split(" ").slice(-1)[0]}`,
    guardianRelation: pick(RELATIONS, `gr${seed}`),
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    dob: `${2000 + seededInt(`d${seed}`, 1, 7)}-${String(seededInt(`m${seed}`, 1, 12)).padStart(2, "0")}-${String(
      seededInt(`dd${seed}`, 1, 28)
    ).padStart(2, "0")}`,
    bloodGroup: pick(BLOOD, `bg${seed}`),
    district: featured.district || pick(DISTRICTS, `di${seed}`),
    permanentAddress: `${featured.district || pick(DISTRICTS, `di${seed}`)}, Nepal`,
    college: featured.college || pick(COLLEGES, `c${seed}`),
    course: featured.course || pick(COURSES, `co${seed}`),
    year: featured.year || pick(["1st Year", "2nd Year", "3rd Year", "4th Year", "Final Year"], `y${seed}`),
    idType: "Citizenship",
    idNumber: `${seededInt(`id${seed}`, 20, 79)}-01-${seededInt(`id2${seed}`, 10, 99)}-${seededInt(`id3${seed}`, 10000, 99999)}`,
    roomId: bed.roomId,
    roomNumber: room.number,
    floor: bed.floor,
    bedId: bed.id,
    bedLabel: bed.bedLabel,
    typeId: bed.typeId,
    typeName: type.name,
    joinDate,
    agreementEnd: addMonths(joinDate, 12),
    monthlyRent: type.monthlyRent,
    depositPaid: type.deposit,
    messOpted: featured.messOpted ?? true,
    balance,
    status, // active | notice | vacated
    tags: featured.tags || [],
    photo: null,
    lastPaymentDate: balance === 0 ? addDays(TODAY, -seededInt(`lp${seed}`, 2, 18)) : addMonths(TODAY, -2),
    kycVerified: seededInt(`kv${seed}`, 0, 9) > 1,
    biometricEnrolled: seededInt(`be${seed}`, 0, 9) > 2,
    accessPin: String(100000 + seededInt(`pin${seed}`, 0, 899999)),
  };
});

export const residentById = Object.fromEntries(residents.map((r) => [r.id, r]));
export const residentByBed = Object.fromEntries(residents.map((r) => [r.bedId, r]));

export function residentOfBed(bedId) {
  return residentByBed[bedId] || null;
}

/* ---- Short-stay guests (dorm beds, direct + OTA) ------------------------- */
const GUEST_NAMES = [
  ["Marco", "Bellini", "Italy", "Passport"],
  ["Tenzin", "Norbu", "India", "Passport"],
  ["Suraj", "Pandey", "Nepal", "Citizenship"],
  ["Lukas", "Meyer", "Germany", "Passport"],
  ["Arjun", "Menon", "India", "Passport"],
  ["Bishnu", "Poudel", "Nepal", "Citizenship"],
  ["Daniel", "Okafor", "Nigeria", "Passport"],
];
const CHANNELS = ["Direct", "Hostelworld", "Booking.com", "Direct", "Airbnb", "Direct", "Hostelworld"];

const occupiedDorm = beds.filter((b) => b.isOccupied && b.typeId === "DORM6");

export const guests = occupiedDorm.map((bed, index) => {
  const [first, last, country, idType] = GUEST_NAMES[index % GUEST_NAMES.length];
  const seed = bed.id;
  const arrival = addDays(TODAY, -seededInt(`ar${seed}`, 0, 5));
  const nights = seededInt(`nt${seed}`, 2, 14);
  const name = `${first} ${last}`;
  return {
    id: `GST-${String(index + 1).padStart(4, "0")}`,
    name,
    initials: initials(name),
    kind: "guest",
    firstName: first,
    lastName: last,
    country,
    phone: phoneFor(`gp${seed}`, "97"),
    email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
    idType,
    idNumber: `${idType === "Passport" ? "P" : "C"}${seededInt(`gi${seed}`, 1000000, 9999999)}`,
    idEncrypted: true,
    bedId: bed.id,
    roomId: bed.roomId,
    roomNumber: bed.roomNumber,
    floor: bed.floor,
    typeId: bed.typeId,
    channel: CHANNELS[index % CHANNELS.length],
    arrivalDate: arrival,
    departureDate: addDays(arrival, nights),
    nights,
    nightlyRate: bed.nightlyRate,
    status: "CheckedIn",
    checkedInAt: `${arrival}T14:0${index}:00+05:45`,
    accessPin: String(100000 + seededInt(`gpin${seed}`, 0, 899999)),
    balance: pick([0, 0, 650, 1300], `gb${seed}`),
  };
});

export const guestById = Object.fromEntries(guests.map((g) => [g.id, g]));
export const guestByBed = Object.fromEntries(guests.map((g) => [g.bedId, g]));

/** Any occupant of a bed — resident or short-stay guest. */
export function occupantOfBed(bedId) {
  return residentByBed[bedId] || guestByBed[bedId] || null;
}

export const people = [...residents, ...guests];
export const peopleById = Object.fromEntries(people.map((p) => [p.id, p]));

/* ---- Staff -------------------------------------------------------------- */
export const staff = [
  { id: "STF-01", name: "Rojina Gautam", role: "Hostel Manager", dept: "Administration", phone: "9848050046", salary: 45000, joinDate: "2022-04-01", shift: "General (8AM–6PM)", status: "active", weeklyOff: "Sat" },
  { id: "STF-02", name: "Krishna Bahadur Thapa", role: "Warden", dept: "Operations", phone: "9841223344", salary: 32000, joinDate: "2022-05-10", shift: "Evening (2PM–11PM)", status: "active", weeklyOff: "Sun" },
  { id: "STF-03", name: "Sita Kumari Nepali", role: "Head Cook", dept: "Kitchen", phone: "9807112233", salary: 28000, joinDate: "2022-04-15", shift: "Kitchen (5AM–8PM)", status: "active", weeklyOff: "Wed" },
  { id: "STF-04", name: "Ram Prasad Shahi", role: "Assistant Cook", dept: "Kitchen", phone: "9814556677", salary: 21000, joinDate: "2023-01-08", shift: "Kitchen (6AM–7PM)", status: "active", weeklyOff: "Thu" },
  { id: "STF-05", name: "Bimala Tamang", role: "Housekeeping", dept: "Housekeeping", phone: "9803445566", salary: 18000, joinDate: "2023-03-20", shift: "Morning (6AM–2PM)", status: "active", weeklyOff: "Tue" },
  { id: "STF-06", name: "Gopal Bhandari", role: "Housekeeping", dept: "Housekeeping", phone: "9817889900", salary: 18000, joinDate: "2024-02-11", shift: "Morning (6AM–2PM)", status: "active", weeklyOff: "Mon" },
  { id: "STF-07", name: "Dilip Chaudhary", role: "Night Security", dept: "Security", phone: "9862334455", salary: 22000, joinDate: "2022-06-01", shift: "Night (10PM–6AM)", status: "active", weeklyOff: "Fri" },
  { id: "STF-08", name: "Hari Lal Yadav", role: "Day Security", dept: "Security", phone: "9845667788", salary: 20000, joinDate: "2023-07-14", shift: "Day (6AM–2PM)", status: "active", weeklyOff: "Sun" },
  { id: "STF-09", name: "Anita Basnet", role: "Accountant", dept: "Finance", phone: "9851778899", salary: 35000, joinDate: "2022-08-05", shift: "General (9AM–5PM)", status: "active", weeklyOff: "Sat" },
  { id: "STF-10", name: "Prakash Rai", role: "Maintenance Technician", dept: "Facility", phone: "9829001122", salary: 24000, joinDate: "2024-05-19", shift: "On-call", status: "active", weeklyOff: "Wed" },
  { id: "STF-11", name: "Sunita Magar", role: "Kitchen Helper", dept: "Kitchen", phone: "9808223344", salary: 16000, joinDate: "2025-01-06", shift: "Kitchen (7AM–4PM)", status: "on-leave", weeklyOff: "Thu" },
];

export const staffById = Object.fromEntries(staff.map((s) => [s.id, s]));

/* ---- Console users + RBAC ---------------------------------------------- */
export const roles = [
  {
    id: "SuperAdmin",
    label: "Super Admin",
    tone: "violet",
    description: "Owner-level access. Full configuration, finance and audit visibility.",
    users: 1,
  },
  {
    id: "Manager",
    label: "Manager",
    tone: "info",
    description: "Day-to-day operations plus finance. Cannot change system configuration or roles.",
    users: 1,
  },
  {
    id: "Warden",
    label: "Warden",
    tone: "ok",
    description: "Residents, attendance, outpass, discipline and complaints. No revenue dashboards.",
    users: 2,
  },
  {
    id: "Accountant",
    label: "Accountant",
    tone: "warn",
    description: "Invoices, payments, receipts, expenses and payroll. Read-only on residents.",
    users: 1,
  },
  {
    id: "DeskAgent",
    label: "Desk Agent",
    tone: "brand",
    description: "Front desk: check-in/out, visitors, enquiries, POS. No configuration or payroll.",
    users: 1,
  },
  {
    id: "Housekeeper",
    label: "Housekeeper",
    tone: "slate",
    description: "Housekeeping board and maintenance tickets only, on the mobile view.",
    users: 2,
  },
];

/* Permission matrix — the RBAC screen renders straight from this. */
export const permissionModules = [
  "Dashboard", "Bed map", "Reservations", "Residents", "Guest ID vault", "Attendance",
  "Invoices", "Payments", "Payroll", "Expenses", "POS", "Mess", "Housekeeping",
  "Maintenance", "Visitors", "Complaints", "Notices", "Reports", "Access control",
  "IoT devices", "Users & roles", "Settings", "Audit log",
];

/* none | read | write | full */
export const permissionMatrix = {
  SuperAdmin: Object.fromEntries(permissionModules.map((m) => [m, "full"])),
  Manager: {
    Dashboard: "full", "Bed map": "full", Reservations: "full", Residents: "full",
    "Guest ID vault": "read", Attendance: "full", Invoices: "full", Payments: "full",
    Payroll: "read", Expenses: "full", POS: "full", Mess: "full", Housekeeping: "full",
    Maintenance: "full", Visitors: "full", Complaints: "full", Notices: "full",
    Reports: "full", "Access control": "write", "IoT devices": "read",
    "Users & roles": "read", Settings: "read", "Audit log": "read",
  },
  Warden: {
    Dashboard: "read", "Bed map": "write", Reservations: "read", Residents: "full",
    "Guest ID vault": "read", Attendance: "full", Invoices: "read", Payments: "none",
    Payroll: "none", Expenses: "none", POS: "read", Mess: "write", Housekeeping: "write",
    Maintenance: "write", Visitors: "full", Complaints: "full", Notices: "write",
    Reports: "read", "Access control": "write", "IoT devices": "none",
    "Users & roles": "none", Settings: "none", "Audit log": "none",
  },
  Accountant: {
    Dashboard: "read", "Bed map": "read", Reservations: "read", Residents: "read",
    "Guest ID vault": "none", Attendance: "read", Invoices: "full", Payments: "full",
    Payroll: "full", Expenses: "full", POS: "write", Mess: "read", Housekeeping: "none",
    Maintenance: "read", Visitors: "none", Complaints: "none", Notices: "read",
    Reports: "full", "Access control": "none", "IoT devices": "none",
    "Users & roles": "none", Settings: "none", "Audit log": "read",
  },
  DeskAgent: {
    Dashboard: "read", "Bed map": "write", Reservations: "full", Residents: "write",
    "Guest ID vault": "write", Attendance: "write", Invoices: "write", Payments: "write",
    Payroll: "none", Expenses: "none", POS: "full", Mess: "read", Housekeeping: "read",
    Maintenance: "write", Visitors: "full", Complaints: "write", Notices: "read",
    Reports: "read", "Access control": "write", "IoT devices": "none",
    "Users & roles": "none", Settings: "none", "Audit log": "none",
  },
  Housekeeper: {
    Dashboard: "none", "Bed map": "read", Reservations: "none", Residents: "none",
    "Guest ID vault": "none", Attendance: "none", Invoices: "none", Payments: "none",
    Payroll: "none", Expenses: "none", POS: "none", Mess: "none", Housekeeping: "full",
    Maintenance: "write", Visitors: "none", Complaints: "read", Notices: "read",
    Reports: "none", "Access control": "none", "IoT devices": "none",
    "Users & roles": "none", Settings: "none", "Audit log": "none",
  },
};

export const users = [
  { id: "U-01", name: "Rojina Gautam", email: "rojina@nkdhostel.com", role: "SuperAdmin", staffId: "STF-01", lastLogin: "2026-08-21 08:12", status: "active", twoFactor: true, sessions: 2 },
  { id: "U-02", name: "Anita Basnet", email: "accounts@nkdhostel.com", role: "Accountant", staffId: "STF-09", lastLogin: "2026-08-21 09:04", status: "active", twoFactor: true, sessions: 1 },
  { id: "U-03", name: "Krishna B. Thapa", email: "warden@nkdhostel.com", role: "Warden", staffId: "STF-02", lastLogin: "2026-08-20 22:41", status: "active", twoFactor: false, sessions: 1 },
  { id: "U-04", name: "Front Desk", email: "desk@nkdhostel.com", role: "DeskAgent", staffId: null, lastLogin: "2026-08-21 07:58", status: "active", twoFactor: false, sessions: 3 },
  { id: "U-05", name: "Bimala Tamang", email: "housekeeping@nkdhostel.com", role: "Housekeeper", staffId: "STF-05", lastLogin: "2026-08-21 06:30", status: "active", twoFactor: false, sessions: 1 },
  { id: "U-06", name: "Gopal Bhandari", email: "gopal@nkdhostel.com", role: "Housekeeper", staffId: "STF-06", lastLogin: "2026-08-19 06:22", status: "active", twoFactor: false, sessions: 0 },
  { id: "U-07", name: "Sabin Regmi", email: "manager@nkdhostel.com", role: "Manager", staffId: null, lastLogin: "2026-08-20 18:15", status: "active", twoFactor: true, sessions: 1 },
  { id: "U-08", name: "Nabin Shrestha", email: "nabin.old@nkdhostel.com", role: "DeskAgent", staffId: null, lastLogin: "2026-03-02 11:20", status: "suspended", twoFactor: false, sessions: 0 },
];

/** The signed-in operator the console renders as. */
export const currentUser = users[0];

export const permTone = { full: "ok", write: "info", read: "warn", none: "slate" };
export const permLabel = { full: "Full", write: "Write", read: "Read", none: "—" };
