"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/server/auth";
import { recordAudit } from "@/lib/server/audit";
import { ok, toFailure, notFound, ruleViolation } from "@/lib/server/result";
import { checkbox, cuid, positiveMoney, nonNegativeMoney, optionalText } from "@/lib/validation/common";
import { bedStatusSchema } from "@/lib/validation/residents";
import { getBedDetail } from "@/lib/server/rooms/queries";

/* ==========================================================================
   ROOM & BED SERVER ACTIONS
   ========================================================================== */

/** Bed detail for the map drawer. */
export async function bedDetailAction(bedId) {
  try {
    await requirePermission("rooms.room.view");
    const bed = await getBedDetail(cuid.parse(bedId));
    if (!bed) throw notFound("Bed");

    return ok({
      id: bed.id,
      label: bed.label,
      status: bed.status,
      notes: bed.notes,
      roomNumber: bed.room.number,
      roomStatus: bed.room.status,
      roomCapacity: bed.room.capacity,
      floorName: bed.room.floor.name,
      floorLevel: bed.room.floor.level,
      roomTypeName: bed.room.roomType.name,
      monthlyRent: String(bed.room.monthlyRent ?? bed.room.roomType.baseMonthlyRent),
      occupant: bed.activeAssignment
        ? {
            assignmentId: bed.activeAssignment.id,
            stayId: bed.activeAssignment.stay.id,
            stayCode: bed.activeAssignment.stay.code,
            residentId: bed.activeAssignment.stay.resident.id,
            residentCode: bed.activeAssignment.stay.resident.code,
            residentName: bed.activeAssignment.stay.resident.fullName,
            residentPhone: bed.activeAssignment.stay.resident.phone,
            assignedFrom: bed.activeAssignment.assignedFrom,
            monthlyRent: String(bed.activeAssignment.monthlyRent),
          }
        : null,
      history: bed.history.map((a) => ({
        id: a.id,
        residentName: a.stay.resident.fullName,
        residentCode: a.stay.resident.code,
        assignedFrom: a.assignedFrom,
        releasedAt: a.releasedAt,
        releaseReason: a.releaseReason,
        status: a.status,
      })),
    });
  } catch (error) {
    return toFailure(error).body;
  }
}

/** Changes a bed's housekeeping / serviceability status. */
export async function setBedStatusAction(payload) {
  try {
    const session = await requirePermission("rooms.room.update");
    const input = bedStatusSchema.parse(payload);

    const bed = await db.bed.findUnique({
      where: { id: input.bedId },
      include: {
        room: { select: { number: true } },
        assignments: { where: { status: "ACTIVE" }, select: { id: true } },
      },
    });
    if (!bed) throw notFound("Bed");

    /* Occupancy is not a status. Marking an occupied bed available would make
       the map lie about where a real person is sleeping. */
    if (bed.assignments.length > 0 && input.status !== "MAINTENANCE_REQUIRED") {
      throw ruleViolation(
        `Bed ${bed.label} in room ${bed.room.number} is occupied. Check the resident out or transfer them first.`
      );
    }

    await db.$transaction(async (tx) => {
      await tx.bed.update({
        where: { id: input.bedId },
        data: { status: input.status, notes: input.notes ?? bed.notes },
      });
      await recordAudit({
        tx,
        session,
        action: "UPDATE",
        entity: "Bed",
        entityId: input.bedId,
        summary: `Bed ${bed.label} in room ${bed.room.number} marked ${input.status.toLowerCase().replace(/_/g, " ")}`,
        before: { status: bed.status },
        after: { status: input.status },
      });
    });

    revalidatePath("/admin/rooms");
    revalidatePath("/admin");
    return ok({ bedId: input.bedId, status: input.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Rooms
   -------------------------------------------------------------------------- */

const roomSchema = z.object({
  hostelId: cuid,
  floorId: cuid,
  roomTypeId: cuid,
  number: z.string().trim().min(1, "Give the room a number.").max(20),
  capacity: z.coerce.number().int().min(1, "At least one bed.").max(20),
  genderAllowance: z.enum(["MALE", "FEMALE", "MIXED"]).default("MALE"),
  monthlyRent: positiveMoney.optional().or(z.literal("").transform(() => undefined)),
  notes: optionalText,
  /* Bed labels are generated A, B, C... to match the rest of the property. */
  createBeds: checkbox.default(true),
});

const BED_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

export async function createRoomAction(payload) {
  try {
    const session = await requirePermission("rooms.room.create");
    const input = roomSchema.parse(payload);

    const existing = await db.room.findUnique({
      where: { hostelId_number: { hostelId: input.hostelId, number: input.number } },
    });
    if (existing) throw ruleViolation(`Room ${input.number} already exists.`);

    const room = await db.$transaction(async (tx) => {
      const created = await tx.room.create({
        data: {
          hostelId: input.hostelId,
          floorId: input.floorId,
          roomTypeId: input.roomTypeId,
          number: input.number,
          capacity: input.capacity,
          genderAllowance: input.genderAllowance,
          monthlyRent: input.monthlyRent ?? null,
          notes: input.notes ?? null,
          status: "ACTIVE",
        },
      });

      if (input.createBeds) {
        await tx.bed.createMany({
          data: Array.from({ length: input.capacity }, (_, i) => ({
            roomId: created.id,
            label: BED_LETTERS[i] ?? `B${i + 1}`,
            status: "AVAILABLE",
          })),
        });
      }

      await recordAudit({
        tx,
        session,
        action: "CREATE",
        entity: "Room",
        entityId: created.id,
        summary: `Created room ${created.number} with ${input.createBeds ? input.capacity : 0} beds`,
      });

      return created;
    });

    revalidatePath("/admin/rooms");
    return ok({ id: room.id, number: room.number });
  } catch (error) {
    return toFailure(error).body;
  }
}

const roomUpdateSchema = z.object({
  roomId: cuid,
  status: z.enum(["ACTIVE", "MAINTENANCE", "OUT_OF_SERVICE"]).optional(),
  genderAllowance: z.enum(["MALE", "FEMALE", "MIXED"]).optional(),
  monthlyRent: positiveMoney.optional().or(z.literal("").transform(() => undefined)),
  notes: optionalText,
});

export async function updateRoomAction(payload) {
  try {
    const session = await requirePermission("rooms.room.update");
    const input = roomUpdateSchema.parse(payload);

    const room = await db.room.findUnique({
      where: { id: input.roomId },
      include: { beds: { include: { assignments: { where: { status: "ACTIVE" }, select: { id: true } } } } },
    });
    if (!room) throw notFound("Room");

    const occupied = room.beds.filter((b) => b.assignments.length > 0).length;

    /* Taking a room out of service while people are living in it would hide
       them from the bed map. */
    if (input.status && input.status !== "ACTIVE" && occupied > 0) {
      throw ruleViolation(
        `Room ${room.number} still has ${occupied} occupied bed${occupied === 1 ? "" : "s"}. Move the residents first.`
      );
    }

    await db.$transaction(async (tx) => {
      const after = await tx.room.update({
        where: { id: input.roomId },
        data: {
          ...(input.status ? { status: input.status } : {}),
          ...(input.genderAllowance ? { genderAllowance: input.genderAllowance } : {}),
          ...(input.monthlyRent !== undefined ? { monthlyRent: input.monthlyRent } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
      await recordAudit({
        tx,
        session,
        action: "UPDATE",
        entity: "Room",
        entityId: input.roomId,
        summary: `Updated room ${room.number}`,
        before: { status: room.status, genderAllowance: room.genderAllowance, monthlyRent: room.monthlyRent },
        after: { status: after.status, genderAllowance: after.genderAllowance, monthlyRent: after.monthlyRent },
      });
    });

    revalidatePath("/admin/rooms");
    return ok({ roomId: input.roomId });
  } catch (error) {
    return toFailure(error).body;
  }
}

/** Archives a room. Rooms with history are never deleted. */
export async function archiveRoomAction(payload) {
  try {
    const session = await requirePermission("rooms.room.archive");
    const { roomId } = z.object({ roomId: cuid }).parse(payload);

    const room = await db.room.findUnique({
      where: { id: roomId },
      include: {
        beds: {
          include: {
            assignments: { select: { id: true, status: true } },
          },
        },
      },
    });
    if (!room) throw notFound("Room");

    const active = room.beds.flatMap((b) => b.assignments).filter((a) => a.status === "ACTIVE");
    if (active.length > 0) {
      throw ruleViolation(`Room ${room.number} is occupied. Check the residents out before archiving it.`);
    }

    await db.$transaction(async (tx) => {
      const now = new Date();
      await tx.room.update({ where: { id: roomId }, data: { archivedAt: now, status: "OUT_OF_SERVICE" } });
      await tx.bed.updateMany({ where: { roomId }, data: { archivedAt: now, status: "OUT_OF_SERVICE" } });
      await recordAudit({
        tx,
        session,
        action: "ARCHIVE",
        entity: "Room",
        entityId: roomId,
        summary: `Archived room ${room.number}`,
        metadata: {
          /* Recorded because archiving is reversible only by a human deciding
             to un-archive; the history count explains why it was not deleted. */
          historicalAssignments: room.beds.flatMap((b) => b.assignments).length,
        },
      });
    });

    revalidatePath("/admin/rooms");
    return ok({ roomId });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Room types
   -------------------------------------------------------------------------- */

const roomTypeSchema = z.object({
  hostelId: cuid,
  code: z.string().trim().min(2, "Give the type a short code.").max(20).toUpperCase(),
  name: z.string().trim().min(2, "Name the room type.").max(80),
  defaultCapacity: z.coerce.number().int().min(1).max(20),
  baseMonthlyRent: positiveMoney,
  baseNightlyRate: positiveMoney.optional().or(z.literal("").transform(() => undefined)),
  securityDeposit: nonNegativeMoney.default("0.00"),
  description: optionalText,
  amenities: z.array(z.string().trim().max(60)).max(20).default([]),
});

export async function createRoomTypeAction(payload) {
  try {
    const session = await requirePermission("rooms.type.manage");
    const input = roomTypeSchema.parse(payload);

    const existing = await db.roomType.findUnique({
      where: { hostelId_code: { hostelId: input.hostelId, code: input.code } },
    });
    if (existing) throw ruleViolation(`A room type with code ${input.code} already exists.`);

    const created = await db.$transaction(async (tx) => {
      const type = await tx.roomType.create({
        data: {
          hostelId: input.hostelId,
          code: input.code,
          name: input.name,
          defaultCapacity: input.defaultCapacity,
          baseMonthlyRent: input.baseMonthlyRent,
          baseNightlyRate: input.baseNightlyRate ?? null,
          securityDeposit: input.securityDeposit,
          description: input.description ?? null,
          amenities: input.amenities,
        },
      });
      await recordAudit({
        tx,
        session,
        action: "CREATE",
        entity: "RoomType",
        entityId: type.id,
        summary: `Created room type ${type.name} (${type.code}) at Rs. ${input.baseMonthlyRent}/month`,
      });
      return type;
    });

    revalidatePath("/admin/rooms");
    return ok({ id: created.id, code: created.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

const roomTypeUpdateSchema = z.object({
  roomTypeId: cuid,
  name: z.string().trim().min(2).max(80).optional(),
  baseMonthlyRent: positiveMoney.optional(),
  baseNightlyRate: positiveMoney.optional().or(z.literal("").transform(() => undefined)),
  securityDeposit: nonNegativeMoney.optional(),
  description: optionalText,
  /* Not optional: an unchecked box is absent from the form post, and `checkbox`
     reads absent as false. That is what makes deactivating a type possible at
     all - with `.optional()` the field was simply skipped and the toggle could
     only ever be turned on. */
  isActive: checkbox,
});

export async function updateRoomTypeAction(payload) {
  try {
    const session = await requirePermission("rooms.type.manage");
    const input = roomTypeUpdateSchema.parse(payload);

    const before = await db.roomType.findUnique({ where: { id: input.roomTypeId } });
    if (!before) throw notFound("Room type");

    await db.$transaction(async (tx) => {
      const after = await tx.roomType.update({
        where: { id: input.roomTypeId },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.baseMonthlyRent ? { baseMonthlyRent: input.baseMonthlyRent } : {}),
          ...(input.baseNightlyRate !== undefined ? { baseNightlyRate: input.baseNightlyRate ?? null } : {}),
          ...(input.securityDeposit ? { securityDeposit: input.securityDeposit } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          isActive: input.isActive,
        },
      });

      await recordAudit({
        tx,
        session,
        action: "UPDATE",
        entity: "RoomType",
        entityId: input.roomTypeId,
        summary: `Updated room type ${before.name}`,
        before: { baseMonthlyRent: before.baseMonthlyRent, securityDeposit: before.securityDeposit, isActive: before.isActive },
        after: { baseMonthlyRent: after.baseMonthlyRent, securityDeposit: after.securityDeposit, isActive: after.isActive },
        /* Rate changes never rewrite issued invoices or open stays: both hold
           their own snapshot of what was agreed. */
        metadata: { note: "Existing stays keep their agreed rent." },
      });
    });

    revalidatePath("/admin/rooms");
    return ok({ roomTypeId: input.roomTypeId });
  } catch (error) {
    return toFailure(error).body;
  }
}
