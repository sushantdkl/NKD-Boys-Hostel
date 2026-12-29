// Local reference configuration only. Prices and policies require approval before use.
export const organizationProfile = {
  name: "NKD Boys Hostel", currency: "NPR", vatRate: "0.00",
  province: "Bagmati", district: "Kathmandu", municipality: "Kathmandu Metropolitan City",
  ward: "10", tole: "New Baneshwor", phone: "+9779848050046", email: "gautamrojina778@gmail.com",
};
export const hostelProfile = {
  name: organizationProfile.name, phone: organizationProfile.phone, email: organizationProfile.email,
  code: "NKD-MAIN", genderPolicy: "MALE", district: organizationProfile.district, tole: organizationProfile.tole,
};

// Property definition - mirrors the real NKD Boys Hostel, New Baneshwor.
// --------------------------------------------------------------------------

export const ROOM_TYPES = [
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

export const FLOORS = [
  { level: 1, name: "Ground Wing" },
  { level: 2, name: "East Wing" },
  { level: 3, name: "West Wing" },
  { level: 4, name: "Terrace Wing" },
];

export const ROOM_PLAN: [string, number, string][] = [
  ["101", 1, "TRIPLE"], ["102", 1, "TRIPLE"], ["103", 1, "QUAD"],
  ["104", 1, "QUADA"],  ["105", 1, "DORM6"],  ["106", 1, "PVT"],
  ["201", 2, "TRIPLE"], ["202", 2, "TRIPLE"], ["203", 2, "QUAD"],
  ["204", 2, "QUAD"],   ["205", 2, "TWIN"],   ["206", 2, "PVT"],
  ["301", 3, "TRIPLE"], ["302", 3, "QUADA"],  ["303", 3, "QUAD"],
  ["304", 3, "TWIN"],   ["305", 3, "DORM6"],  ["306", 3, "TRIPLE"],
  ["401", 4, "PVT"],    ["402", 4, "TWIN"],   ["403", 4, "TRIPLE"], ["404", 4, "QUAD"],
];

/* Room 404 is offline for re-tiling; its beds follow it out of service. */
export const OUT_OF_SERVICE_ROOMS = new Set(["404"]);
export const MAINTENANCE_BEDS = new Set(["302-D"]);

export const BED_LETTERS = ["A", "B", "C", "D", "E", "F"];

export const MEAL_PLANS = [
  { code: "FULL",   name: "Full Board",        b: true,  l: true,  s: true,  d: true,  charge: "7500.00", perMeal: "180.00",
    description: "Breakfast, lunch, snacks and dinner, every day." },
  { code: "TWO",    name: "Two Meals",         b: true,  l: false, s: false, d: true,  charge: "5200.00", perMeal: "180.00",
    description: "Breakfast and dinner - for residents out at college all day." },
  { code: "DINNER", name: "Dinner Only",       b: false, l: false, s: false, d: true,  charge: "3200.00", perMeal: "200.00",
    description: "Evening meal only." },
];

export const ASSET_CATEGORIES = [
  { code: "BED",   name: "Beds & Mattresses", life: 84 },
  { code: "DESK",  name: "Study Desks & Chairs", life: 72 },
  { code: "WARD",  name: "Wardrobes & Lockers", life: 96 },
  { code: "ELEC",  name: "Electrical & Fans", life: 60 },
  { code: "GEYS",  name: "Geysers & Water Heating", life: 48 },
  { code: "NET",   name: "Networking & WiFi", life: 36 },
  { code: "KITCH", name: "Kitchen Equipment", life: 60 },
  { code: "SAFE",  name: "Safety & Firefighting", life: 60 },
];

export const STOCK_ITEMS = [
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

export const LAUNDRY_PRICES = [
  { code: "SHIRT",  name: "Shirt / T-shirt", price: "35.00", hours: 48 },
  { code: "TROUS",  name: "Trousers / Jeans", price: "45.00", hours: 48 },
  { code: "BEDSH",  name: "Bed Sheet",        price: "60.00", hours: 72 },
  { code: "TOWEL",  name: "Towel",            price: "30.00", hours: 48 },
  { code: "JACKET", name: "Jacket / Hoodie",  price: "90.00", hours: 72 },
  { code: "BLANK",  name: "Blanket",          price: "180.00", hours: 96 },
];

export const NUMBER_SEQUENCES = [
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

export const SETTINGS = [
  { key: "org.currency",            value: "NPR",              type: "STRING",  category: "General",  label: "Currency" },
  { key: "org.timezone",            value: "Asia/Kathmandu",   type: "STRING",  category: "General",  label: "Timezone" },
  { key: "billing.vatRate",         value: "0.00",            type: "DECIMAL", category: "Billing",  label: "VAT rate (%)" },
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
  { key: "display.showBsDates",     value: "false",            type: "BOOLEAN", category: "Display",  label: "Show Bikram Sambat dates alongside AD" },
];

// --------------------------------------------------------------------------

