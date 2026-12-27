/* ==========================================================================
   INVENTORY SPINE — room types, rooms, bed-level records.
   Mirrors the production schema: rooms(room_number, gender_allowance,
   base_price, floor, is_active) and beds(bed_label, smart_lock_device_id,
   current_condition). Bed is the atomic unit of inventory, not the room.
   ========================================================================== */

import { pick, seededInt } from "@/lib/format";

export const BED_CONDITIONS = ["Clean", "Dirty", "Bed-Stripped", "Maintenance_Required", "Out_Of_Service"];
export const GENDER_ALLOWANCE = ["Male", "Mixed", "Female"];

/* ---- Room types / rate plans -------------------------------------------- */
export const roomTypes = [
  {
    id: "PVT",
    name: "Private Single",
    category: "Private",
    beds: 1,
    genderAllowance: "Male",
    monthlyRent: 22000,
    nightlyRate: 1600,
    messCharge: 0,
    deposit: 22000,
    minStayMonths: 3,
    shortStay: true,
    attachedBath: true,
    amenities: ["Attached washroom", "Study desk", "Wardrobe", "Balcony", "Geyser"],
    blurb: "Single occupancy with attached washroom — for final-year students and working professionals.",
  },
  {
    id: "TWIN",
    name: "2-Bed Sharing",
    category: "Semi-Private",
    beds: 2,
    genderAllowance: "Male",
    monthlyRent: 14500,
    nightlyRate: 1100,
    messCharge: 0,
    deposit: 14500,
    minStayMonths: 3,
    shortStay: false,
    attachedBath: false,
    amenities: ["2 occupants only", "Two study desks", "Extra quiet wing", "Ample daylight"],
    blurb: "High-privacy setup for senior students and exam preparation. Limited seats.",
  },
  {
    id: "TRIPLE",
    name: "3-Bed Sharing",
    category: "Sharing",
    beds: 3,
    genderAllowance: "Male",
    monthlyRent: 12000,
    nightlyRate: 850,
    messCharge: 0,
    deposit: 12000,
    minStayMonths: 3,
    shortStay: false,
    attachedBath: false,
    amenities: ["3 dedicated beds", "Study desk each", "Wardrobe each", "Daily cleaning"],
    blurb: "Best balance of budget, comfort and hostel social life. Our most-requested room.",
    popular: true,
  },
  {
    id: "QUADA",
    name: "4-Bed Attached",
    category: "Sharing",
    beds: 4,
    genderAllowance: "Male",
    monthlyRent: 13000,
    nightlyRate: 780,
    messCharge: 0,
    deposit: 13000,
    minStayMonths: 3,
    shortStay: false,
    attachedBath: true,
    amenities: ["Attached washroom", "Group friendly", "Direct hot water", "Full amenities"],
    blurb: "Attached private washroom with maximum floor space — popular with friend groups.",
  },
  {
    id: "QUAD",
    name: "4-Bed Standard",
    category: "Sharing",
    beds: 4,
    genderAllowance: "Male",
    monthlyRent: 11000,
    nightlyRate: 700,
    messCharge: 0,
    deposit: 11000,
    minStayMonths: 3,
    shortStay: false,
    attachedBath: false,
    amenities: ["Economical", "Full meal access", "Mesh WiFi", "Spacious layout"],
    blurb: "The economical package, with no compromise on meal quality or security.",
  },
  {
    id: "DORM6",
    name: "6-Bed Male Dorm",
    category: "Male Dorm",
    beds: 6,
    genderAllowance: "Male",
    monthlyRent: 9500,
    nightlyRate: 650,
    messCharge: 0,
    deposit: 5000,
    minStayMonths: 0,
    shortStay: true,
    attachedBath: false,
    amenities: ["Nightly & weekly stays", "Personal locker", "Reading lamp per bunk", "Shared washroom"],
    blurb: "Bunk dorm open to nightly and weekly stays — sold direct and through OTA channels.",
  },
];

export const roomTypeById = Object.fromEntries(roomTypes.map((t) => [t.id, t]));

/* ---- Rooms -------------------------------------------------------------- */
const roomPlan = [
  // floor 1
  ["101", 1, "TRIPLE"], ["102", 1, "TRIPLE"], ["103", 1, "QUAD"],
  ["104", 1, "QUADA"], ["105", 1, "DORM6"], ["106", 1, "PVT"],
  // floor 2
  ["201", 2, "TRIPLE"], ["202", 2, "TRIPLE"], ["203", 2, "QUAD"],
  ["204", 2, "QUAD"], ["205", 2, "TWIN"], ["206", 2, "PVT"],
  // floor 3
  ["301", 3, "TRIPLE"], ["302", 3, "QUADA"], ["303", 3, "QUAD"],
  ["304", 3, "TWIN"], ["305", 3, "DORM6"], ["306", 3, "TRIPLE"],
  // floor 4
  ["401", 4, "PVT"], ["402", 4, "TWIN"], ["403", 4, "TRIPLE"], ["404", 4, "QUAD"],
];

const WINGS = { 1: "Ground Wing", 2: "East Wing", 3: "West Wing", 4: "Terrace Wing" };

export const rooms = roomPlan.map(([number, floor, typeId]) => {
  const type = roomTypeById[typeId];
  return {
    id: `R${number}`,
    number,
    floor,
    wing: WINGS[floor],
    typeId,
    typeName: type.name,
    capacity: type.beds,
    genderAllowance: type.genderAllowance,
    basePricePerNight: type.nightlyRate,
    monthlyRent: type.monthlyRent,
    attachedBath: type.attachedBath,
    isActive: number !== "404", // 404 is under renovation
    note: number === "404" ? "Floor re-tiling — offline until 5 Sep 2026" : "",
    acUnit: ["106", "206", "401"].includes(number),
    meterId: `EM-${number}`,
  };
});

export const roomById = Object.fromEntries(rooms.map((r) => [r.id, r]));

/* ---- Beds ---------------------------------------------------------------
   Every physical bed is its own record with a smart-lock device id, so the
   access-control and housekeeping modules address hardware per bed.
   ------------------------------------------------------------------------- */
const BED_LETTERS = ["A", "B", "C", "D", "E", "F"];

/** Beds intentionally left vacant / offline so occupancy is realistic. */
const VACANT_BEDS = new Set([
  "R103-D", "R105-E", "R105-F", "R203-C", "R204-D",
  "R303-D", "R305-D", "R305-E", "R305-F", "R402-B",
]);
const OFFLINE_BEDS = new Set(["R404-A", "R404-B", "R404-C", "R404-D", "R302-D"]);

export const beds = rooms.flatMap((room) =>
  Array.from({ length: room.capacity }, (_, i) => {
    const label = BED_LETTERS[i];
    const id = `${room.id}-${label}`;
    const offline = OFFLINE_BEDS.has(id);
    const vacant = VACANT_BEDS.has(id) || offline;
    return {
      id,
      bedCode: id,
      bedLabel: `Bed ${label}`,
      roomId: room.id,
      roomNumber: room.number,
      floor: room.floor,
      typeId: room.typeId,
      isBunk: room.typeId === "DORM6",
      bunkPosition: room.typeId === "DORM6" ? (i % 2 === 0 ? "Lower" : "Upper") : null,
      smartLockDeviceId: `LK-${room.number}-${label}`,
      isOccupied: !vacant,
      currentCondition: offline
        ? id === "R302-D"
          ? "Maintenance_Required"
          : "Out_Of_Service"
        : vacant
          ? pick(["Clean", "Clean", "Dirty", "Bed-Stripped"], id)
          : "Clean",
      lastCleanedAt: `2026-08-${String(seededInt(id, 17, 21)).padStart(2, "0")}`,
      monthlyRent: room.monthlyRent,
      nightlyRate: room.basePricePerNight,
    };
  })
);

export const bedById = Object.fromEntries(beds.map((b) => [b.id, b]));

export const bedsByRoom = rooms.reduce((acc, room) => {
  acc[room.id] = beds.filter((b) => b.roomId === room.id);
  return acc;
}, {});

/* ---- Inventory rollups -------------------------------------------------- */
export const inventory = {
  totalRooms: rooms.length,
  activeRooms: rooms.filter((r) => r.isActive).length,
  totalBeds: beds.length,
  sellableBeds: beds.filter((b) => b.currentCondition !== "Out_Of_Service").length,
  occupiedBeds: beds.filter((b) => b.isOccupied).length,
  vacantBeds: beds.filter((b) => !b.isOccupied && b.currentCondition !== "Out_Of_Service").length,
  offlineBeds: beds.filter((b) => b.currentCondition === "Out_Of_Service").length,
  dirtyBeds: beds.filter((b) => b.currentCondition === "Dirty" || b.currentCondition === "Bed-Stripped").length,
  maintenanceBeds: beds.filter((b) => b.currentCondition === "Maintenance_Required").length,
};

inventory.occupancyRate = Number(((inventory.occupiedBeds / inventory.sellableBeds) * 100).toFixed(1));

export function occupancyByFloor() {
  return [1, 2, 3, 4].map((floor) => {
    const list = beds.filter((b) => b.floor === floor);
    const sellable = list.filter((b) => b.currentCondition !== "Out_Of_Service");
    const occupied = list.filter((b) => b.isOccupied);
    return {
      floor,
      wing: WINGS[floor],
      total: list.length,
      sellable: sellable.length,
      occupied: occupied.length,
      vacant: sellable.length - occupied.length,
      rate: sellable.length ? Number(((occupied.length / sellable.length) * 100).toFixed(1)) : 0,
    };
  });
}

export function occupancyByType() {
  return roomTypes.map((type) => {
    const list = beds.filter((b) => b.typeId === type.id);
    const occupied = list.filter((b) => b.isOccupied).length;
    return {
      ...type,
      totalBeds: list.length,
      occupied,
      vacant: list.length - occupied,
      rate: list.length ? Number(((occupied / list.length) * 100).toFixed(1)) : 0,
      rooms: rooms.filter((r) => r.typeId === type.id).length,
    };
  });
}

export const conditionTone = {
  Clean: "ok",
  Dirty: "warn",
  "Bed-Stripped": "info",
  Maintenance_Required: "violet",
  Out_Of_Service: "bad",
};

export const conditionLabel = {
  Clean: "Clean",
  Dirty: "Dirty",
  "Bed-Stripped": "Bed stripped",
  Maintenance_Required: "Needs repair",
  Out_Of_Service: "Out of service",
};
