import "server-only";
import { db } from "@/server/db";

/* ==========================================================================
   ROOM & BED QUERIES

   Occupancy is DERIVED, always. There is no `isOccupied` column anywhere in the
   schema: a bed is occupied precisely when it has a BedAssignment row with
   status = ACTIVE. Every helper here starts from that fact, so the bed map, the
   dashboard KPIs and the reports can never disagree with each other.

   `Bed.status` is a separate axis - serviceability, not occupancy. A bed can be
   empty and still unsellable because it is DIRTY or OUT_OF_SERVICE.
   ========================================================================== */

/** The one include that resolves "who is in this bed, right now". */
const ACTIVE_OCCUPANT = {
  where: { status: "ACTIVE" },
  include: {
    stay: {
      include: {
        resident: {
          select: { id: true, code: true, fullName: true, phone: true, type: true, status: true },
        },
      },
    },
  },
};

/** A bed is sellable when nothing structural stops it being let. */
export function isSellable(bed) {
  return bed.status !== "OUT_OF_SERVICE" && bed.status !== "MAINTENANCE_REQUIRED";
}

/**
 * Room-level occupancy, folded from its beds.
 * `EMPTY | PARTIAL | FULL | OFFLINE` - the PARTIAL representation the brief
 * asks for at room level, computed rather than stored.
 */
export function roomOccupancy(room) {
  const beds = room.beds ?? [];
  const sellable = beds.filter(isSellable);
  const occupied = beds.filter((bed) => (bed.assignments?.length ?? 0) > 0);

  if (room.status === "OUT_OF_SERVICE" || room.status === "MAINTENANCE" || sellable.length === 0) {
    return { state: "OFFLINE", occupied: occupied.length, sellable: sellable.length, total: beds.length };
  }
  if (occupied.length === 0) {
    return { state: "EMPTY", occupied: 0, sellable: sellable.length, total: beds.length };
  }
  if (occupied.length >= sellable.length) {
    return { state: "FULL", occupied: occupied.length, sellable: sellable.length, total: beds.length };
  }
  return { state: "PARTIAL", occupied: occupied.length, sellable: sellable.length, total: beds.length };
}

/**
 * Maps a bed to a `CellGrid` state.
 *
 * Occupancy is checked FIRST and wins outright. A bed can legitimately be
 * occupied and flagged MAINTENANCE_REQUIRED at the same time (something in the
 * room needs fixing while the resident is still living there); showing that as
 * plain "maintenance" would erase the person sleeping in it, and an operator
 * scanning the map for free beds would read it as available-once-repaired.
 * Condition is still visible on the bed's drawer and in the room detail.
 */
export function bedCellState(bed) {
  if ((bed.assignments?.length ?? 0) > 0) return "full";
  if (bed.status === "OUT_OF_SERVICE") return "off";
  if (bed.status === "MAINTENANCE_REQUIRED") return "maint";
  if (bed.status === "DIRTY") return "dirty";
  if (bed.status === "BED_STRIPPED") return "strip";
  return "free";
}

export const BED_STATE_LEGEND = [
  { state: "free", label: "Available" },
  { state: "full", label: "Occupied" },
  { state: "dirty", label: "Dirty" },
  { state: "strip", label: "Stripped" },
  { state: "maint", label: "Maintenance" },
  { state: "off", label: "Out of service" },
];

/**
 * The whole property, floor by floor, with every bed's live occupant.
 * One query with nested includes rather than N+1 per room.
 */
export async function getPropertyMap({ hostelId } = {}) {
  const floors = await db.floor.findMany({
    where: { hostelId, isActive: true },
    orderBy: { level: "asc" },
    include: {
      rooms: {
        where: { archivedAt: null },
        orderBy: { number: "asc" },
        include: {
          roomType: { select: { id: true, code: true, name: true, baseMonthlyRent: true } },
          beds: {
            where: { archivedAt: null },
            orderBy: { label: "asc" },
            include: { assignments: ACTIVE_OCCUPANT },
          },
        },
      },
    },
  });

  return floors.map((floor) => ({
    ...floor,
    rooms: floor.rooms.map((room) => ({ ...room, occupancy: roomOccupancy(room) })),
  }));
}

/** Property-wide totals, folded from the same source the bed map uses. */
export async function getOccupancyBeds({ hostelId } = {}) {
  const beds = await db.bed.findMany({
    where: { archivedAt: null, room: { archivedAt: null, ...(hostelId ? { hostelId } : {}) } },
    select: {
      id: true,
      status: true,
      room: { select: { id: true, status: true, floor: {select: {id:true, name:true, level:true}} } },
      assignments: { where: { status: "ACTIVE" }, select: { id: true } },
    },
  });

  return beds;
}

export async function getOccupancySummary(options) {
  return summarizeBeds(await getOccupancyBeds(options));
}

export function summarizeBeds(beds) {
  const totalBeds = beds.length;
  const offline = beds.filter((b) => !isSellable(b) || b.room.status !== "ACTIVE");
  const sellableBeds = totalBeds - offline.length;
  const occupiedBeds = beds.filter((b) => b.assignments.length > 0).length;
  const dirtyBeds = beds.filter((b) => b.assignments.length === 0 && (b.status === "DIRTY" || b.status === "BED_STRIPPED")).length;

  const roomIds = new Set(beds.map((b) => b.room.id));

  return {
    totalRooms: roomIds.size,
    totalBeds,
    sellableBeds,
    occupiedBeds,
    vacantBeds: Math.max(0, sellableBeds - occupiedBeds),
    offlineBeds: offline.length,
    dirtyBeds,
    /* Occupancy is against sellable stock, not total: counting a room that is
       being re-tiled as "vacant" would flatter the number. */
    occupancyRate: sellableBeds > 0 ? (occupiedBeds / sellableBeds) * 100 : 0,
  };
}

/** Beds a resident could actually be put in, for the admission wizard. */
export async function getAssignableBeds({ hostelId, roomId } = {}) {
  const roomScope = {
    archivedAt: null,
    status: "ACTIVE",
    ...(roomId ? { id: roomId } : {}),
    ...(hostelId ? { hostelId } : {}),
  };

  const [beds, activeAssignments] = await Promise.all([
    db.bed.findMany({
      where: {
        archivedAt: null,
        status: "AVAILABLE",
        assignments: { none: { status: "ACTIVE" } },
        room: roomScope,
      },
      orderBy: [{ room: { number: "asc" } }, { label: "asc" }],
      include: {
        room: {
          select: {
            id: true,
            number: true,
            capacity: true,
            monthlyRent: true,
            genderAllowance: true,
            floor: { select: { id: true, level: true, name: true } },
            roomType: { select: { id: true, code: true, name: true, baseMonthlyRent: true, securityDeposit: true } },
          },
        },
      },
    }),
    /* One query for every live assignment in scope, folded into a per-room
       count below. */
    db.bedAssignment.findMany({
      where: { status: "ACTIVE", bed: { room: roomScope } },
      select: { bed: { select: { roomId: true } } },
    }),
  ]);

  const activeByRoom = new Map();
  for (const assignment of activeAssignments) {
    const key = assignment.bed.roomId;
    activeByRoom.set(key, (activeByRoom.get(key) ?? 0) + 1);
  }

  return beds
    /* A room's capacity is a ceiling independent of how many bed rows it holds,
       so an over-provisioned room can be full while some of its beds still look
       free. Filtering here stops the wizard offering a bed that
       `assertBedIsAssignable` would reject at commit - after ten steps of
       data entry. */
    .filter((bed) => (activeByRoom.get(bed.room.id) ?? 0) < bed.room.capacity)
    .map((bed) => ({
      id: bed.id,
      label: bed.label,
      status: bed.status,
      roomId: bed.room.id,
      roomNumber: bed.room.number,
      floorLevel: bed.room.floor.level,
      floorName: bed.room.floor.name,
      roomTypeId: bed.room.roomType.id,
      roomTypeName: bed.room.roomType.name,
      genderAllowance: bed.room.genderAllowance,
      /* A room may override its type's rate; the room wins when it does. */
      monthlyRent: String(bed.room.monthlyRent ?? bed.room.roomType.baseMonthlyRent),
      securityDeposit: String(bed.room.roomType.securityDeposit),
    }));
}

/** One bed with its full context, for the bed-map drawer. */
export async function getBedDetail(bedId) {
  const bed = await db.bed.findUnique({
    where: { id: bedId },
    include: {
      room: {
        include: {
          floor: { select: { level: true, name: true } },
          roomType: { select: { code: true, name: true, baseMonthlyRent: true } },
        },
      },
      assignments: {
        orderBy: { assignedFrom: "desc" },
        take: 10,
        include: {
          stay: {
            include: {
              resident: { select: { id: true, code: true, fullName: true, phone: true, status: true } },
            },
          },
        },
      },
    },
  });

  if (!bed) return null;

  const active = bed.assignments.find((a) => a.status === "ACTIVE") ?? null;
  return { ...bed, activeAssignment: active, history: bed.assignments.filter((a) => a.id !== active?.id) };
}

/** Rooms table data, with derived occupancy per row. */
export async function listRooms({ hostelId } = {}) {
  const rooms = await db.room.findMany({
    where: { archivedAt: null, ...(hostelId ? { hostelId } : {}) },
    orderBy: [{ number: "asc" }],
    include: {
      floor: { select: { level: true, name: true } },
      roomType: { select: { code: true, name: true, baseMonthlyRent: true } },
      beds: {
        where: { archivedAt: null },
        select: { id: true, status: true, assignments: { where: { status: "ACTIVE" }, select: { id: true } } },
      },
    },
  });

  return rooms.map((room) => {
    const occupancy = roomOccupancy(room);
    return {
      id: room.id,
      number: room.number,
      status: room.status,
      capacity: room.capacity,
      genderAllowance: room.genderAllowance,
      notes: room.notes,
      floorLevel: room.floor.level,
      floorName: room.floor.name,
      roomTypeCode: room.roomType.code,
      roomTypeName: room.roomType.name,
      monthlyRent: String(room.monthlyRent ?? room.roomType.baseMonthlyRent),
      occupied: occupancy.occupied,
      sellable: occupancy.sellable,
      totalBeds: occupancy.total,
      occupancyState: occupancy.state,
    };
  });
}

/** Room types with live utilisation. */
export async function listRoomTypes({ hostelId } = {}) {
  const types = await db.roomType.findMany({
    where: { ...(hostelId ? { hostelId } : {}) },
    orderBy: { baseMonthlyRent: "desc" },
    include: {
      rooms: {
        where: { archivedAt: null },
        include: {
          beds: {
            where: { archivedAt: null },
            select: { id: true, status: true, assignments: { where: { status: "ACTIVE" }, select: { id: true } } },
          },
        },
      },
    },
  });

  return types.map((type) => {
    const beds = type.rooms.flatMap((r) => r.beds);
    const sellable = beds.filter(isSellable).length;
    const occupied = beds.filter((b) => b.assignments.length > 0).length;
    return {
      id: type.id,
      code: type.code,
      name: type.name,
      description: type.description,
      amenities: type.amenities,
      defaultCapacity: type.defaultCapacity,
      baseMonthlyRent: String(type.baseMonthlyRent),
      baseNightlyRate: type.baseNightlyRate ? String(type.baseNightlyRate) : null,
      securityDeposit: String(type.securityDeposit),
      isActive: type.isActive,
      roomCount: type.rooms.length,
      bedCount: beds.length,
      sellable,
      occupied,
      utilisation: sellable > 0 ? (occupied / sellable) * 100 : 0,
    };
  });
}

/** Floors and room types, for wizard and filter dropdowns. */
export async function getPropertyOptions({ hostelId } = {}) {
  const [floors, roomTypes, hostels] = await Promise.all([
    db.floor.findMany({
      where: { isActive: true, ...(hostelId ? { hostelId } : {}) },
      orderBy: { level: "asc" },
      select: { id: true, level: true, name: true },
    }),
    db.roomType.findMany({
      where: { isActive: true, ...(hostelId ? { hostelId } : {}) },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, baseMonthlyRent: true, securityDeposit: true, defaultCapacity: true },
    }),
    db.hostel.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, code: true } }),
  ]);

  return {
    hostels,
    floors,
    roomTypes: roomTypes.map((t) => ({
      ...t,
      baseMonthlyRent: String(t.baseMonthlyRent),
      securityDeposit: String(t.securityDeposit),
    })),
  };
}
