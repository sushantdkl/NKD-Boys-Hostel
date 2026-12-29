import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { conflict, notFound, ruleViolation } from "@/server/result";

/* ==========================================================================
   ATTENDANCE & LEAVE MUTATIONS

   Everything here APPENDS. Nothing updates an attendance event, because the
   database will not allow it: a trigger rejects UPDATE and DELETE on
   AttendanceEvent outright.

   Leave, by contrast, is a request with a lifecycle, so LeaveRequest rows do
   change status - but the attendance events that mark leave starting and
   ending are still appended, never edited.
   ========================================================================== */

/** Records a resident moving in or out. */
export async function recordEvent(input, session) {
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Resident" WHERE id = ${input.residentId} FOR UPDATE`;
    const resident = await tx.resident.findUnique({
      where: { id: input.residentId },
      select: { id: true, code: true, fullName: true, status: true },
    });
    if (!resident) throw notFound("Resident");
    if (resident.status === "CHECKED_OUT") {
      throw ruleViolation(`${resident.fullName} has checked out and is no longer in house.`);
    }

    const event = await tx.attendanceEvent.create({
      data: {
        residentId: resident.id,
        type: input.type,
        source: input.source,
        occurredAt: input.occurredAt,
        remarks: input.remarks ?? null,
        recordedById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "AttendanceEvent",
      entityId: event.id,
      summary: `${resident.fullName} marked ${input.type === "IN" ? "in" : "out"}`,
      metadata: { occurredAt: input.occurredAt, source: input.source },
    });

    return event;
  });
}

/** The actor and exact preview instant identify a retriable roll call in this organization. */
export async function recordBulkEvents(input, session) {
  const { id: actor, organizationId } = session.user;
  const ids = [...new Set(input.residentIds)].sort();
  if (!ids.length || ids.length !== input.residentIds.length) throw ruleViolation("Select each resident once.");
  const instant = input.occurredAt.toISOString();
  const fingerprint = createHash("sha256").update(JSON.stringify([ids, input.type, input.remarks ?? null])).digest("hex");

  return db.transaction(async tx => {
    const [batch] = await tx.sql`
      INSERT INTO "AttendanceBatch" ("organizationId", "actorId", "occurredAt", fingerprint, count)
      VALUES (${organizationId}, ${actor}, ${instant}, ${fingerprint}, ${ids.length})
      ON CONFLICT DO NOTHING RETURNING id, count`;
    if (!batch) {
      const [prior] = await tx.sql`SELECT id, count, fingerprint FROM "AttendanceBatch"
        WHERE "organizationId" = ${organizationId} AND "actorId" = ${actor} AND "occurredAt" = ${instant}`;
      if (prior?.fingerprint !== fingerprint) throw conflict("A different roll call already exists for that time.");
      return { id: prior.id, count: prior.count };
    }

    const stays = await tx.sql`
      SELECT s.id, s."residentId" FROM "Stay" s JOIN "Resident" r ON r.id = s."residentId"
      JOIN "Hostel" h ON h.id = s."hostelId"
      WHERE h."organizationId" = ${organizationId} AND h."isActive" AND s."residentId" = ANY(${ids})
        AND s.status IN ('ACTIVE','NOTICE_PERIOD') AND r.status IN ('ACTIVE','NOTICE_PERIOD')
        AND s."admissionDate" <= ${instant}::timestamp::date
      ORDER BY s.id FOR UPDATE OF s`;
    if (stays.length !== ids.length) throw ruleViolation("The roster changed. Refresh and review the selected residents.");

    await tx.sql`WITH events AS (
      INSERT INTO "AttendanceEvent" (id, "residentId", type, source, "occurredAt", remarks, "recordedById")
      SELECT gen_random_uuid()::text, s."residentId", ${input.type}::"AttendanceEventType", 'MANUAL', ${instant}::timestamp,
        ${input.remarks ?? null}, ${actor} FROM "Stay" s WHERE s.id = ANY(${stays.map(s => s.id)})
      RETURNING id, "residentId", "occurredAt"
    )
    INSERT INTO "AttendanceBatchMark" ("batchId", "stayId", "occurredAt", "eventId")
    SELECT ${batch.id}::uuid, s.id, e."occurredAt", e.id FROM events e
    JOIN "Stay" s ON s."residentId" = e."residentId" WHERE s.id = ANY(${stays.map(s => s.id)})`;

    await recordAudit({
      tx, session, action: "CREATE", entity: "AttendanceBatch", entityId: batch.id,
      summary: `Marked ${batch.count} resident(s) ${input.type === "IN" ? "in" : "out"}`,
      metadata: { count: batch.count, occurredAt: instant },
    });
    return batch;
  });
}

/**
 * Appends a correction against an earlier reading.
 *
 * The original event stays exactly where it is. `foldState` treats anything a
 * correction points at as superseded, so the corrected value is what counts
 * while the mistake remains visible and auditable.
 */
export async function correctEvent(input, session) {
  return db.transaction(async (tx) => {
    const original = await tx.attendanceEvent.findUnique({
      where: { id: input.correctsId },
      include: { resident: { select: { id: true, fullName: true } } },
    });
    if (!original) throw notFound("Attendance event");
    if (original.residentId !== input.residentId) {
      throw ruleViolation("That event belongs to a different resident.");
    }
    if (original.type === "MANUAL_CORRECTION") {
      throw ruleViolation("That entry is already a correction. Correct the original reading instead.");
    }

    const existing = await tx.attendanceEvent.findFirst({ where: { correctsId: input.correctsId } });
    if (existing) throw ruleViolation("That reading has already been corrected.");

    const correction = await tx.attendanceEvent.create({
      data: {
        residentId: input.residentId,
        type: "MANUAL_CORRECTION",
        source: "MANUAL",
        occurredAt: input.occurredAt,
        correctsId: input.correctsId,
        remarks: input.remarks,
        recordedById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "AttendanceEvent",
      entityId: correction.id,
      summary: `Corrected an attendance reading for ${original.resident.fullName}`,
      metadata: {
        correctsEventId: original.id,
        originalType: original.type,
        originalOccurredAt: original.occurredAt,
        newOccurredAt: input.occurredAt,
        reason: input.remarks,
      },
    });

    return correction;
  });
}

/* --------------------------------------------------------------------------
   Leave
   -------------------------------------------------------------------------- */

export async function requestLeave(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Resident" WHERE id = ${input.residentId} FOR UPDATE`;
    const resident = await tx.resident.findUnique({
      where: { id: input.residentId },
      select: { id: true, code: true, fullName: true, status: true },
    });
    if (!resident) throw notFound("Resident");
    if (resident.status === "CHECKED_OUT") {
      throw ruleViolation(`${resident.fullName} has already checked out.`);
    }

    /* Two overlapping approved leaves would make the board ambiguous about
       where somebody actually is. */
    const clash = await tx.leaveRequest.findFirst({
      where: {
        residentId: resident.id,
        status: { in: ["REQUESTED", "APPROVED", "IN_PROGRESS", "OVERDUE"] },
        fromDate: { lte: input.toDate },
        toDate: { gte: input.fromDate },
      },
      select: { code: true, fromDate: true, toDate: true },
    });
    if (clash) {
      throw ruleViolation(`That overlaps leave ${clash.code} which is already on file for those dates.`);
    }

    const code = await nextNumber(tx, { organizationId, key: SequenceKey.LEAVE });

    const leave = await tx.leaveRequest.create({
      data: {
        code,
        residentId: resident.id,
        status: "REQUESTED",
        fromDate: input.fromDate,
        toDate: input.toDate,
        reason: input.reason,
        expectedReturnAt: input.expectedReturnAt ? new Date(input.expectedReturnAt) : null,
        applicationFileId: input.applicationFileId ?? null,
        remarks: input.remarks ?? null,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "LeaveRequest",
      entityId: leave.id,
      summary: `Leave ${code} requested for ${resident.fullName}`,
      metadata: { fromDate: input.fromDate, toDate: input.toDate, reason: input.reason },
    });

    return leave;
  });
}

/**
 * Approves or rejects leave.
 * Approving appends a LEAVE_STARTED event when the leave has already begun, so
 * the board reflects reality immediately rather than at the next roll call.
 */
export async function decideLeave(input, session) {
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "LeaveRequest" WHERE id = ${input.leaveRequestId} FOR UPDATE`;
    const leave = await tx.leaveRequest.findUnique({
      where: { id: input.leaveRequestId },
      include: { resident: { select: { id: true, fullName: true } } },
    });
    if (!leave) throw notFound("Leave request");
    if (leave.status !== "REQUESTED") {
      throw ruleViolation(`Leave ${leave.code} has already been ${leave.status.toLowerCase().replace(/_/g, " ")}.`);
    }

    const approved = input.decision === "APPROVED";
    const now = new Date();
    const alreadyStarted = approved && leave.fromDate <= now;

    const updated = await tx.leaveRequest.update({
      where: { id: leave.id },
      data: {
        status: approved ? (alreadyStarted ? "IN_PROGRESS" : "APPROVED") : "REJECTED",
        decidedAt: now,
        decidedById: session.user.id,
        decisionRemarks: input.decisionRemarks ?? null,
      },
    });

    if (alreadyStarted) {
      await tx.attendanceEvent.create({
        data: {
          residentId: leave.residentId,
          type: "LEAVE_STARTED",
          source: "SYSTEM",
          occurredAt: now,
          leaveRequestId: leave.id,
          remarks: `Leave ${leave.code} approved and already under way.`,
          recordedById: session.user.id,
        },
      });
    }

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "LeaveRequest",
      entityId: leave.id,
      summary: `${approved ? "Approved" : "Rejected"} leave ${leave.code} for ${leave.resident.fullName}`,
      metadata: { decision: input.decision, remarks: input.decisionRemarks ?? null },
    });

    return updated;
  });
}

/** Records a resident coming back, closing the leave and marking them in. */
export async function recordLeaveReturn(input, session) {
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "LeaveRequest" WHERE id = ${input.leaveRequestId} FOR UPDATE`;
    const leave = await tx.leaveRequest.findUnique({
      where: { id: input.leaveRequestId },
      include: { resident: { select: { id: true, fullName: true } } },
    });
    if (!leave) throw notFound("Leave request");
    if (!["APPROVED", "IN_PROGRESS", "OVERDUE"].includes(leave.status)) {
      throw ruleViolation(`Leave ${leave.code} is ${leave.status.toLowerCase().replace(/_/g, " ")} and cannot be closed.`);
    }
    if (leave.actualReturnAt) throw ruleViolation("That return has already been recorded.");

    const returnedAt = input.returnedAt;

    const updated = await tx.leaveRequest.update({
      where: { id: leave.id },
      data: { status: "COMPLETED", actualReturnAt: returnedAt },
    });

    /* Two appends: the leave ending, and the resident being back in house. */
    await tx.attendanceEvent.createMany({
      data: [
        {
          residentId: leave.residentId,
          type: "LEAVE_ENDED",
          source: "MANUAL",
          occurredAt: returnedAt,
          leaveRequestId: leave.id,
          remarks: input.remarks ?? `Returned from leave ${leave.code}.`,
          recordedById: session.user.id,
        },
        {
          residentId: leave.residentId,
          type: "IN",
          source: "MANUAL",
          occurredAt: returnedAt,
          remarks: `Back from leave ${leave.code}.`,
          recordedById: session.user.id,
        },
      ],
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "LeaveRequest",
      entityId: leave.id,
      summary: `${leave.resident.fullName} returned from leave ${leave.code}`,
      metadata: { returnedAt, expected: leave.expectedReturnAt },
    });

    return updated;
  });
}

export async function cancelLeave(input, session) {
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "LeaveRequest" WHERE id = ${input.leaveRequestId} FOR UPDATE`;
    const leave = await tx.leaveRequest.findUnique({
      where: { id: input.leaveRequestId },
      include: { resident: { select: { fullName: true } } },
    });
    if (!leave) throw notFound("Leave request");
    if (["COMPLETED", "CANCELLED", "REJECTED"].includes(leave.status)) {
      throw ruleViolation(`Leave ${leave.code} is already closed.`);
    }

    const updated = await tx.leaveRequest.update({
      where: { id: leave.id },
      data: { status: "CANCELLED", decisionRemarks: input.reason, decidedAt: new Date(), decidedById: session.user.id },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "LeaveRequest",
      entityId: leave.id,
      summary: `Cancelled leave ${leave.code} for ${leave.resident.fullName}`,
      metadata: { reason: input.reason },
    });

    return updated;
  });
}

/** Flags leave whose expected return has passed. Safe to run repeatedly. */
export async function markOverdueLeave(session) {
  const now = new Date();

  const candidates = await db.leaveRequest.findMany({
    where: { status: { in: ["APPROVED", "IN_PROGRESS"] }, actualReturnAt: null },
    select: { id: true, code: true, toDate: true, expectedReturnAt: true },
  });

  const overdue = candidates.filter((l) => (l.expectedReturnAt ?? l.toDate) < now);
  if (overdue.length === 0) return 0;

  return db.transaction(async tx => {
    const { count } = await tx.leaveRequest.updateMany({
      where: { id: { in: overdue.map(l => l.id) }, status: { in: ["APPROVED", "IN_PROGRESS"] }, actualReturnAt: null },
      data: { status: "OVERDUE" },
    });
    if (count && session) {
      await recordAudit({
        tx, session, action: "UPDATE", entity: "LeaveRequest",
        summary: `Flagged ${count} leave request(s) as overdue`,
      });
    }
    return count;
  });
}
