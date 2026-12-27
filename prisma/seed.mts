import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";
import { hash as argonHash } from "@node-rs/argon2";
import { PERMISSIONS, SYSTEM_ROLES, SUPER_ADMIN_CODE } from "../lib/server/permissions.js";

/* ==========================================================================
   SEED

   Establishes the property spine and the security model for a fresh database:
   organisation, hostel, floors, room types, rooms, beds, permissions, roles,
   the first super-admin, settings and number sequences.

   Idempotent: every write is an upsert keyed on a natural unique, so running
   it twice changes nothing. It seeds STRUCTURE, not operational data - there
   are no fake residents, invoices or payments here, because those must only
   ever arrive through the real admission and billing workflows.
   ========================================================================== */

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const db = new PrismaClient({ adapter });

const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

// --------------------------------------------------------------------------
// Property definition - mirrors the real NKD Boys Hostel, New Baneshwor.
// --------------------------------------------------------------------------

const ROOM_TYPES = [
  { code: "PVT",    name: "Private Single",    capacity: 1, rent: "22000.00", nightly: "1600.00", deposit: "22000.00",
    amenities: ["Attached washroom", "Study desk", "Wardrobe", "Balcony", "Geyser"],
    description: "Single occupancy with attached washroom." },
  { code: "TWIN",   name: "2-Bed Sharing",     capacity: 2, rent: "14500.00", nightly: "1100.00", deposit: "14500.00",
    amenities: ["2 occupants only", "Two study desks", "Extra quiet wing"],
    description: "High-privacy setup for senior students." },
  { code: "TRIPLE", name: "3-Bed Sharing",     capacity: 3, rent: "12000.00", nightly: "850.00",  deposit: "12000.00",
    amenities: ["3 dedicated beds", "Study desk each", "Wardrobe each", "Daily cleaning"],
    description: "Best balance of budget, comfort and hostel social life." },
  { code: "QUADA",  name: "4-Bed Attached",    capacity: 4, rent: "13000.00", nightly: "780.00",  deposit: "13000.00",
    amenities: ["Attached washroom", "Group friendly", "Direct hot water"],
    description: "Attached private washroom with maximum floor space." },
  { code: "QUAD",   name: "4-Bed Standard",    capacity: 4, rent: "11000.00", nightly: "700.00",  deposit: "11000.00",
    amenities: ["Economical", "Full meal access", "Mesh WiFi", "Spacious layout"],
    description: "The economical package." },
  { code: "DORM6",  name: "6-Bed Male Dorm",   capacity: 6, rent: "9500.00",  nightly: "650.00",  deposit: "5000.00",
    amenities: ["Nightly & weekly stays", "Personal locker", "Reading lamp per bunk"],
    description: "Bunk dorm open to nightly and weekly stays." },
];

const FLOORS = [
  { level: 1, name: "Ground Wing" },
  { level: 2, name: "East Wing" },
  { level: 3, name: "West Wing" },
  { level: 4, name: "Terrace Wing" },
];

const ROOM_PLAN: [string, number, string][] = [
  ["101", 1, "TRIPLE"], ["102", 1, "TRIPLE"], ["103", 1, "QUAD"],
  ["104", 1, "QUADA"],  ["105", 1, "DORM6"],  ["106", 1, "PVT"],
  ["201", 2, "TRIPLE"], ["202", 2, "TRIPLE"], ["203", 2, "QUAD"],
  ["204", 2, "QUAD"],   ["205", 2, "TWIN"],   ["206", 2, "PVT"],
  ["301", 3, "TRIPLE"], ["302", 3, "QUADA"],  ["303", 3, "QUAD"],
  ["304", 3, "TWIN"],   ["305", 3, "DORM6"],  ["306", 3, "TRIPLE"],
  ["401", 4, "PVT"],    ["402", 4, "TWIN"],   ["403", 4, "TRIPLE"], ["404", 4, "QUAD"],
];

/* Room 404 is offline for re-tiling; its beds follow it out of service. */
const OUT_OF_SERVICE_ROOMS = new Set(["404"]);
const MAINTENANCE_BEDS = new Set(["302-D"]);

const BED_LETTERS = ["A", "B", "C", "D", "E", "F"];

const MEAL_PLANS = [
  { code: "FULL",   name: "Full Board",        b: true,  l: true,  s: true,  d: true,  charge: "7500.00", perMeal: "180.00",
    description: "Breakfast, lunch, snacks and dinner, every day." },
  { code: "TWO",    name: "Two Meals",         b: true,  l: false, s: false, d: true,  charge: "5200.00", perMeal: "180.00",
    description: "Breakfast and dinner - for residents out at college all day." },
  { code: "DINNER", name: "Dinner Only",       b: false, l: false, s: false, d: true,  charge: "3200.00", perMeal: "200.00",
    description: "Evening meal only." },
];

const ASSET_CATEGORIES = [
  { code: "BED",   name: "Beds & Mattresses", life: 84 },
  { code: "DESK",  name: "Study Desks & Chairs", life: 72 },
  { code: "WARD",  name: "Wardrobes & Lockers", life: 96 },
  { code: "ELEC",  name: "Electrical & Fans", life: 60 },
  { code: "GEYS",  name: "Geysers & Water Heating", life: 48 },
  { code: "NET",   name: "Networking & WiFi", life: 36 },
  { code: "KITCH", name: "Kitchen Equipment", life: 60 },
  { code: "SAFE",  name: "Safety & Firefighting", life: 60 },
];

const STOCK_ITEMS = [
  { code: "RICE",   name: "Rice (Basmati)",      category: "Grains",     unit: "kg",   kitchen: true,  reorder: "50.000" },
  { code: "DAL",    name: "Lentils (Mixed Dal)", category: "Grains",     unit: "kg",   kitchen: true,  reorder: "25.000" },
  { code: "OIL",    name: "Cooking Oil",         category: "Groceries",  unit: "ltr",  kitchen: true,  reorder: "20.000" },
  { code: "LPG",    name: "LPG Cylinder",        category: "Fuel",       unit: "pcs",  kitchen: true,  reorder: "3.000" },
  { code: "VEG",    name: "Vegetables (Mixed)",  category: "Fresh",      unit: "kg",   kitchen: true,  reorder: "15.000" },
  { code: "SOAP",   name: "Bathroom Soap",       category: "Cleaning",   unit: "pcs",  kitchen: false, reorder: "40.000" },
  { code: "PHENYL", name: "Floor Cleaner",       category: "Cleaning",   unit: "ltr",  kitchen: false, reorder: "10.000" },
  { code: "SHEET",  name: "Bed Sheets",          category: "Linen",      unit: "pcs",  kitchen: false, reorder: "20.000" },
  { code: "PILLOW", name: "Pillow Covers",       category: "Linen",      unit: "pcs",  kitchen: false, reorder: "20.000" },
  { code: "BULB",   name: "LED Bulbs",           category: "Electrical", unit: "pcs",  kitchen: false, reorder: "15.000" },
];

const LAUNDRY_PRICES = [
  { code: "SHIRT",  name: "Shirt / T-shirt", price: "35.00", hours: 48 },
  { code: "TROUS",  name: "Trousers / Jeans", price: "45.00", hours: 48 },
  { code: "BEDSH",  name: "Bed Sheet",        price: "60.00", hours: 72 },
  { code: "TOWEL",  name: "Towel",            price: "30.00", hours: 48 },
  { code: "JACKET", name: "Jacket / Hoodie",  price: "90.00", hours: 72 },
  { code: "BLANK",  name: "Blanket",          price: "180.00", hours: 96 },
];

const NUMBER_SEQUENCES = [
  { key: "RESIDENT",       prefix: "NKD-RES" },
  { key: "STAY",           prefix: "NKD-STY" },
  { key: "INVOICE",        prefix: "NKD-INV" },
  { key: "RECEIPT",        prefix: "NKD-RCP" },
  { key: "REFUND",         prefix: "NKD-REF" },
  { key: "PURCHASE_ORDER", prefix: "NKD-PO" },
  { key: "EXPENSE",        prefix: "NKD-EXP" },
  { key: "COMPLAINT",      prefix: "NKD-CMP" },
  { key: "MAINTENANCE",    prefix: "NKD-MNT" },
  { key: "LEAVE",          prefix: "NKD-LV" },
  { key: "LAUNDRY",        prefix: "NKD-LND" },
  { key: "ASSET",          prefix: "NKD-AST" },
  { key: "DAMAGE",         prefix: "NKD-DMG" },
  { key: "STAFF",          prefix: "NKD-STF" },
  { key: "PAYROLL",        prefix: "NKD-PAY" },
];

const SETTINGS = [
  { key: "org.currency",            value: "NPR",              type: "STRING",  category: "General",  label: "Currency" },
  { key: "org.timezone",            value: "Asia/Kathmandu",   type: "STRING",  category: "General",  label: "Timezone" },
  { key: "org.fiscalYearStart",     value: "07-16",            type: "STRING",  category: "General",  label: "Fiscal year start (MM-DD)" },
  { key: "billing.vatRate",         value: "13.00",            type: "DECIMAL", category: "Billing",  label: "VAT rate (%)" },
  { key: "billing.vatEnabled",      value: "false",            type: "BOOLEAN", category: "Billing",  label: "Charge VAT on resident invoices" },
  { key: "billing.defaultBillingDay", value: "1",              type: "NUMBER",  category: "Billing",  label: "Default rent due day" },
  { key: "billing.lateFeeAfterDays", value: "7",               type: "NUMBER",  category: "Billing",  label: "Apply late fee after (days)" },
  { key: "billing.lateFeeAmount",   value: "500.00",           type: "DECIMAL", category: "Billing",  label: "Late fee amount" },
  { key: "billing.paymentModes",    value: '["CASH","BANK","QR","ONLINE"]', type: "JSON", category: "Billing", label: "Enabled payment modes" },
  { key: "residents.idTypesAccepted", value: '["CITIZENSHIP","PASSPORT","COLLEGE_ID","NATIONAL_ID"]', type: "JSON", category: "Residents", label: "Accepted identification types" },
  { key: "residents.idRequired",    value: "true",             type: "BOOLEAN", category: "Residents", label: "Require identification at admission" },
  { key: "residents.noticePeriodDays", value: "30",            type: "NUMBER",  category: "Residents", label: "Notice period (days)" },
  { key: "attendance.gateOpen",     value: "05:30",            type: "STRING",  category: "Attendance", label: "Gate opens" },
  { key: "attendance.gateClose",    value: "22:00",            type: "STRING",  category: "Attendance", label: "Gate closes" },
  { key: "display.showBsDates",     value: "true",             type: "BOOLEAN", category: "Display",  label: "Show Bikram Sambat dates alongside AD" },
];

// --------------------------------------------------------------------------

async function main() {
  console.log("Seeding NKD Boys Hostel...\n");

  // --- Organisation ------------------------------------------------------
  const organization = await db.organization.upsert({
    where: { id: "nkd-org" },
    update: {},
    create: {
      id: "nkd-org",
      name: "NKD Boys Hostel",
      legalName: "NKD Boys Hostel Pvt. Ltd.",
      panNo: "601234567",
      regNo: "KMC/HST/2022/0148",
      email: "gautamrojina778@gmail.com",
      phone: "+9779848050046",
      currency: "NPR",
      vatRate: "13.00",
      province: "Bagmati",
      district: "Kathmandu",
      municipality: "Kathmandu Metropolitan City",
      ward: "10",
      tole: "New Baneshwor",
    },
  });
  console.log(`  organisation   ${organization.name}`);

  // --- Hostel ------------------------------------------------------------
  const hostel = await db.hostel.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: "NKD-MAIN" } },
    update: {},
    create: {
      organizationId: organization.id,
      name: "NKD Boys Hostel",
      code: "NKD-MAIN",
      genderPolicy: "MALE",
      phone: "+9779848050046",
      email: "gautamrojina778@gmail.com",
      province: "Bagmati",
      district: "Kathmandu",
      municipality: "Kathmandu Metropolitan City",
      ward: "10",
      tole: "New Baneshwor",
      landmark: "Near Parliament Building Water Tank",
    },
  });
  console.log(`  hostel         ${hostel.name}`);

  // --- Floors ------------------------------------------------------------
  const floorByLevel = new Map<number, string>();
  for (const floor of FLOORS) {
    const row = await db.floor.upsert({
      where: { hostelId_level: { hostelId: hostel.id, level: floor.level } },
      update: { name: floor.name },
      create: { hostelId: hostel.id, level: floor.level, name: floor.name },
    });
    floorByLevel.set(floor.level, row.id);
  }
  console.log(`  floors         ${floorByLevel.size}`);

  // --- Room types --------------------------------------------------------
  const roomTypeByCode = new Map<string, { id: string; rent: string }>();
  for (const type of ROOM_TYPES) {
    const row = await db.roomType.upsert({
      where: { hostelId_code: { hostelId: hostel.id, code: type.code } },
      update: {
        name: type.name,
        defaultCapacity: type.capacity,
        baseMonthlyRent: type.rent,
        baseNightlyRate: type.nightly,
        securityDeposit: type.deposit,
        amenities: type.amenities,
        description: type.description,
      },
      create: {
        hostelId: hostel.id,
        code: type.code,
        name: type.name,
        defaultCapacity: type.capacity,
        baseMonthlyRent: type.rent,
        baseNightlyRate: type.nightly,
        securityDeposit: type.deposit,
        amenities: type.amenities,
        description: type.description,
      },
    });
    roomTypeByCode.set(type.code, { id: row.id, rent: type.rent });
  }
  console.log(`  room types     ${roomTypeByCode.size}`);

  // --- Rooms and beds ----------------------------------------------------
  let bedCount = 0;
  for (const [number, level, typeCode] of ROOM_PLAN) {
    const type = ROOM_TYPES.find((t) => t.code === typeCode)!;
    const typeRow = roomTypeByCode.get(typeCode)!;
    const outOfService = OUT_OF_SERVICE_ROOMS.has(number);

    const room = await db.room.upsert({
      where: { hostelId_number: { hostelId: hostel.id, number } },
      update: {
        floorId: floorByLevel.get(level)!,
        roomTypeId: typeRow.id,
        capacity: type.capacity,
        status: outOfService ? "OUT_OF_SERVICE" : "ACTIVE",
      },
      create: {
        hostelId: hostel.id,
        floorId: floorByLevel.get(level)!,
        roomTypeId: typeRow.id,
        number,
        capacity: type.capacity,
        genderAllowance: "MALE",
        status: outOfService ? "OUT_OF_SERVICE" : "ACTIVE",
        notes: outOfService ? "Floor re-tiling - offline until further notice." : null,
      },
    });

    for (let i = 0; i < type.capacity; i += 1) {
      const label = BED_LETTERS[i];
      const key = `${number}-${label}`;
      const status = outOfService
        ? "OUT_OF_SERVICE"
        : MAINTENANCE_BEDS.has(key)
          ? "MAINTENANCE_REQUIRED"
          : "AVAILABLE";

      await db.bed.upsert({
        where: { roomId_label: { roomId: room.id, label } },
        update: { status },
        create: { roomId: room.id, label, status },
      });
      bedCount += 1;
    }
  }
  console.log(`  rooms          ${ROOM_PLAN.length}`);
  console.log(`  beds           ${bedCount}`);

  // --- Permissions -------------------------------------------------------
  for (const permission of PERMISSIONS) {
    await db.permission.upsert({
      where: { code: permission.code },
      update: { module: permission.module, action: permission.action, description: permission.description },
      create: permission,
    });
  }
  const permissionByCode = new Map(
    (await db.permission.findMany({ select: { id: true, code: true } })).map((p) => [p.code, p.id])
  );
  console.log(`  permissions    ${permissionByCode.size}`);

  // --- Roles -------------------------------------------------------------
  const roleByCode = new Map<string, string>();
  for (const role of SYSTEM_ROLES) {
    const row = await db.role.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: role.code } },
      update: { name: role.name, description: role.description, isSystem: true },
      create: {
        organizationId: organization.id,
        code: role.code,
        name: role.name,
        description: role.description,
        isSystem: true,
      },
    });
    roleByCode.set(role.code, row.id);

    /* Re-grant declaratively: the catalogue is the source of truth, so a role's
       grants converge on it rather than accumulating drift. */
    await db.rolePermission.deleteMany({ where: { roleId: row.id } });
    await db.rolePermission.createMany({
      data: role.permissions
        .map((code) => permissionByCode.get(code))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: row.id, permissionId })),
      skipDuplicates: true,
    });
  }
  console.log(`  roles          ${roleByCode.size}`);

  // --- First super admin -------------------------------------------------
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@nkdboyshostel.com.np").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "ChangeMe#2083";
  const passwordHash = await argonHash(adminPassword, ARGON_OPTIONS);

  const admin = await db.user.upsert({
    where: { email: adminEmail },
    update: { roleId: roleByCode.get(SUPER_ADMIN_CODE)!, status: "ACTIVE" },
    create: {
      organizationId: organization.id,
      email: adminEmail,
      fullName: process.env.SEED_ADMIN_NAME || "Super Admin",
      passwordHash,
      status: "ACTIVE",
      roleId: roleByCode.get(SUPER_ADMIN_CODE)!,
      /* Forces a change on first sign-in, so the seeded password cannot become
         the long-lived production credential. */
      mustChangePassword: true,
      passwordChangedAt: new Date(),
    },
  });
  console.log(`  super admin    ${admin.email}`);

  // --- Meal plans --------------------------------------------------------
  for (const plan of MEAL_PLANS) {
    await db.mealPlan.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: plan.code } },
      update: { name: plan.name, monthlyCharge: plan.charge, perMealCharge: plan.perMeal },
      create: {
        organizationId: organization.id,
        code: plan.code,
        name: plan.name,
        includesBreakfast: plan.b,
        includesLunch: plan.l,
        includesSnacks: plan.s,
        includesDinner: plan.d,
        monthlyCharge: plan.charge,
        perMealCharge: plan.perMeal,
        description: plan.description,
      },
    });
  }
  console.log(`  meal plans     ${MEAL_PLANS.length}`);

  // --- Asset categories --------------------------------------------------
  for (const category of ASSET_CATEGORIES) {
    await db.assetCategory.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: category.code } },
      update: { name: category.name, usefulLifeMonths: category.life },
      create: {
        organizationId: organization.id,
        code: category.code,
        name: category.name,
        usefulLifeMonths: category.life,
      },
    });
  }
  console.log(`  asset cats     ${ASSET_CATEGORIES.length}`);

  // --- Stock items -------------------------------------------------------
  for (const item of STOCK_ITEMS) {
    await db.stockItem.upsert({
      where: { organizationId_code: { organizationId: organization.id, code: item.code } },
      update: { name: item.name, reorderLevel: item.reorder },
      create: {
        organizationId: organization.id,
        code: item.code,
        name: item.name,
        category: item.category,
        unit: item.unit,
        isKitchenItem: item.kitchen,
        reorderLevel: item.reorder,
      },
    });
  }
  console.log(`  stock items    ${STOCK_ITEMS.length}`);

  // --- Laundry price list ------------------------------------------------
  for (const item of LAUNDRY_PRICES) {
    await db.laundryItemPrice.upsert({
      where: { code: item.code },
      update: { name: item.name, unitPrice: item.price, turnaroundHours: item.hours },
      create: { code: item.code, name: item.name, unitPrice: item.price, turnaroundHours: item.hours },
    });
  }
  console.log(`  laundry prices ${LAUNDRY_PRICES.length}`);

  // --- Number sequences --------------------------------------------------
  const scope = fiscalYearScope();
  for (const sequence of NUMBER_SEQUENCES) {
    await db.numberSequence.upsert({
      where: {
        organizationId_key_scope: { organizationId: organization.id, key: sequence.key, scope },
      },
      update: {},
      create: {
        organizationId: organization.id,
        key: sequence.key,
        scope,
        prefix: sequence.prefix,
        padding: 4,
        nextValue: 1,
      },
    });
  }
  console.log(`  sequences      ${NUMBER_SEQUENCES.length} (scope ${scope})`);

  // --- Settings ----------------------------------------------------------
  for (const setting of SETTINGS) {
    await db.setting.upsert({
      where: { organizationId_key: { organizationId: organization.id, key: setting.key } },
      update: { label: setting.label, category: setting.category },
      create: {
        organizationId: organization.id,
        key: setting.key,
        value: setting.value,
        valueType: setting.type as never,
        category: setting.category,
        label: setting.label,
      },
    });
  }
  console.log(`  settings       ${SETTINGS.length}`);

  console.log("\nSeed complete.");
  console.log(`Sign in at /admin/login as ${adminEmail}`);
  console.log("You will be asked to set a new password on first sign-in.\n");
}

/** Mirrors lib/server/numbering.js so seeded scopes match allocated ones. */
function fiscalYearScope(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const afterShrawan1 = month > 7 || (month === 7 && day >= 16);
  const bsStart = afterShrawan1 ? year + 57 : year + 56;
  const bsEnd = String((bsStart + 1) % 100).padStart(2, "0");
  return `${bsStart}-${bsEnd}`;
}

main()
  .catch((error) => {
    console.error("\nSeed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
