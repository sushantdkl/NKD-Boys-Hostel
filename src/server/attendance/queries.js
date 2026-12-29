import "server-only";
import { db } from "@/server/db";

/* ==========================================================================
   ATTENDANCE

   Event-sourced. There is no "attendance record for today" row anywhere: a
   resident's current state is FOLDED from their events, newest first. That is
   what makes the history trustworthy - nothing can be quietly rewritten,
   because nothing is ever written twice.

   The database enforces this too: an UPDATE or DELETE on AttendanceEvent is
   rejected by a trigger. A mistake is corrected by appending a
   MANUAL_CORRECTION that points at the event it supersedes.
   ========================================================================== */

function startOfDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function endOfDay(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59, 999));
}

/**
 * Folds a resident's events into their current state.
 *
 * Corrections supersede what they point at, so a corrected reading stops
 * counting without being deleted.
 */
export function foldState(events) {
  /* A correction supersedes the reading it points at. */
  const superseded = new Set(events.filter((e) => e.correctsId).map((e) => e.correctsId));

  /* A leave that has ENDED can no longer describe where someone is now. Without
     this, approving leave that has already begun (which stamps LEAVE_STARTED at
     the moment of approval) would outrank a return recorded for an earlier
     time, and the resident would read as still away after they had come back. */
  const endedLeaves = new Set(
    events.filter((e) => e.type === "LEAVE_ENDED" && e.leaveRequestId).map((e) => e.leaveRequestId)
  );

  const effective = events
    .filter((e) => !superseded.has(e.id))
    .filter((e) => !(e.type === "LEAVE_STARTED" && e.leaveRequestId && endedLeaves.has(e.leaveRequestId)))
    .sort((a, b) => {
      const byOccurred = new Date(b.occurredAt) - new Date(a.occurredAt);
      if (byOccurred !== 0) return byOccurred;
      /* Same instant: whichever was entered later is the operator's final word. */
      return new Date(b.recordedAt ?? 0) - new Date(a.recordedAt ?? 0);
    });

  const latest = effective[0] ?? null;
  if (!latest) return { state: "UNKNOWN", since: null, lastEvent: null };

  const state =
    latest.type === "IN" || latest.type === "LEAVE_ENDED"
      ? "IN"
      : latest.type === "OUT"
        ? "OUT"
        : latest.type === "LEAVE_STARTED"
          ? "ON_LEAVE"
          : "IN";

  return { state, since: latest.occurredAt, lastEvent: latest };
}

/** Everyone in house, with their live in/out/leave state. */
export async function getAttendanceBoard({ date } = {}) {
  const day = startOfDay(date ? new Date(date) : new Date());
  const dayEnd = endOfDay(date ? new Date(date) : new Date());

  const residents = await db.resident.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      code: true,
      fullName: true,
      phone: true,
      status: true,
      stays: {
        where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
        take: 1,
        select: {
          bedAssignments: {
            where: { status: "ACTIVE" },
            select: { bed: { select: { label: true, room: { select: { number: true } } } } },
          },
        },
      },
      /* The whole history matters for folding, but a window is enough to
         determine the current state and today's movements. */
      attendanceEvents: {
        orderBy: { occurredAt: "desc" },
        take: 40,
        select: {
          id: true,
          type: true,
          occurredAt: true,
          recordedAt: true,
          correctsId: true,
          leaveRequestId: true,
          remarks: true,
          source: true,
        },
      },
      leaveRequests: {
        where: { status: { in: ["APPROVED", "IN_PROGRESS", "OVERDUE"] } },
        orderBy: { fromDate: "desc" },
        take: 1,
        select: { id: true, code: true, fromDate: true, toDate: true, status: true, expectedReturnAt: true, reason: true },
      },
    },
  });

  const now = new Date();

  return residents.map((resident) => {
    const folded = foldState(resident.attendanceEvents);
    const leave = resident.leaveRequests[0] ?? null;
    const assignment = resident.stays[0]?.bedAssignments[0] ?? null;

    /* A resident is on leave if their state says so, or if an approved leave
       covers today - the second case catches leave that starts without anybody
       scanning them out. */
    const onLeaveToday = Boolean(leave && leave.fromDate <= dayEnd && leave.toDate >= day);
    const state = folded.state === "ON_LEAVE" || onLeaveToday ? "ON_LEAVE" : folded.state;

    const expectedBack = leave?.expectedReturnAt ?? (leave ? endOfDay(new Date(leave.toDate)) : null);
    const overdue = Boolean(leave && expectedBack && expectedBack < now && state === "ON_LEAVE");

    const todaysEvents = resident.attendanceEvents.filter(
      (e) => new Date(e.occurredAt) >= day && new Date(e.occurredAt) <= dayEnd
    );

    return {
      id: resident.id,
      code: resident.code,
      fullName: resident.fullName,
      phone: resident.phone,
      roomNumber: assignment?.bed.room.number ?? null,
      bedLabel: assignment?.bed.label ?? null,
      state,
      since: folded.since,
      lastRemarks: folded.lastEvent?.remarks ?? null,
      movementsToday: todaysEvents.length,
      leave: leave
        ? {
            id: leave.id,
            code: leave.code,
            fromDate: leave.fromDate,
            toDate: leave.toDate,
            status: leave.status,
            reason: leave.reason,
            expectedReturnAt: expectedBack,
          }
        : null,
      overdue,
    };
  });
}

/** The live feed: recent events across everyone. */
export async function getLiveFeed({ limit = 60, from, to } = {}) {
  const events = await db.attendanceEvent.findMany({
    where: from || to ? { occurredAt: { gte: from ?? undefined, lte: to ?? undefined } } : {},
    orderBy: { occurredAt: "desc" },
    take: limit,
    include: {
      resident: { select: { id: true, code: true, fullName: true } },
      recordedBy: { select: { fullName: true } },
      corrects: { select: { id: true, type: true, occurredAt: true } },
    },
  });

  return events.map((e) => ({
    id: e.id,
    type: e.type,
    source: e.source,
    occurredAt: e.occurredAt,
    recordedAt: e.recordedAt,
    remarks: e.remarks,
    residentId: e.resident.id,
    residentName: e.resident.fullName,
    residentCode: e.resident.code,
    recordedByName: e.recordedBy?.fullName ?? null,
    corrects: e.corrects ? { id: e.corrects.id, type: e.corrects.type, occurredAt: e.corrects.occurredAt } : null,
  }));
}

/** A single resident's full event history, for the drawer. */
export async function getResidentAttendance(residentId, { limit = 200 } = {}) {
  const resident = await db.resident.findUnique({
    where: { id: residentId },
    select: { id: true, code: true, fullName: true },
  });
  if (!resident) return null;

  const [events, leaves] = await Promise.all([
    db.attendanceEvent.findMany({
      where: { residentId },
      orderBy: { occurredAt: "desc" },
      take: limit,
      include: {
        recordedBy: { select: { fullName: true } },
        corrects: { select: { id: true, type: true, occurredAt: true } },
      },
    }),
    db.leaveRequest.findMany({
      where: { residentId },
      orderBy: { fromDate: "desc" },
      include: { decidedBy: { select: { fullName: true } } },
    }),
  ]);

  const superseded = new Set(events.filter((e) => e.correctsId).map((e) => e.correctsId));

  return {
    resident,
    state: foldState(events),
    events: events.map((e) => ({
      id: e.id,
      type: e.type,
      source: e.source,
      occurredAt: e.occurredAt,
      remarks: e.remarks,
      recordedByName: e.recordedBy?.fullName ?? null,
      correctsId: e.correctsId,
      isSuperseded: superseded.has(e.id),
    })),
    leaves: leaves.map((l) => ({
      id: l.id,
      code: l.code,
      status: l.status,
      fromDate: l.fromDate,
      toDate: l.toDate,
      reason: l.reason,
      expectedReturnAt: l.expectedReturnAt,
      actualReturnAt: l.actualReturnAt,
      decisionRemarks: l.decisionRemarks,
      decidedByName: l.decidedBy?.fullName ?? null,
    })),
  };
}

/** Leave requests, newest first. */
export async function listLeaveRequests({ status } = {}) {
  const leaves = await db.leaveRequest.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { fromDate: "desc" }],
    include: {
      resident: {
        select: {
          id: true,
          code: true,
          fullName: true,
          phone: true,
          stays: {
            where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } },
            take: 1,
            select: {
              bedAssignments: {
                where: { status: "ACTIVE" },
                select: { bed: { select: { label: true, room: { select: { number: true } } } } },
              },
            },
          },
        },
      },
      decidedBy: { select: { fullName: true } },
      applicationFile: { select: { originalName: true } },
    },
  });

  const now = new Date();

  return leaves.map((l) => {
    const assignment = l.resident.stays[0]?.bedAssignments[0] ?? null;
    const expectedBack = l.expectedReturnAt ?? endOfDay(new Date(l.toDate));
    return {
      id: l.id,
      code: l.code,
      status: l.status,
      fromDate: l.fromDate,
      toDate: l.toDate,
      reason: l.reason,
      remarks: l.remarks,
      expectedReturnAt: expectedBack,
      actualReturnAt: l.actualReturnAt,
      decisionRemarks: l.decisionRemarks,
      decidedByName: l.decidedBy?.fullName ?? null,
      applicationFileName: l.applicationFile?.originalName ?? null,
      residentId: l.resident.id,
      residentCode: l.resident.code,
      residentName: l.resident.fullName,
      residentPhone: l.resident.phone,
      roomNumber: assignment?.bed.room.number ?? null,
      bedLabel: assignment?.bed.label ?? null,
      /* Past their expected return and still not back. */
      overdue: ["APPROVED", "IN_PROGRESS", "OVERDUE"].includes(l.status) && !l.actualReturnAt && expectedBack < now,
      days: Math.round((new Date(l.toDate) - new Date(l.fromDate)) / 86400000) + 1,
    };
  });
}

/** Headline counts for the attendance board. */
export async function getAttendanceSummary({ date } = {}) {
  return summarizeAttendance(await getAttendanceBoard({ date }));
}

export function summarizeAttendance(board) {
  return {
    total: board.length,
    in: board.filter((r) => r.state === "IN").length,
    out: board.filter((r) => r.state === "OUT").length,
    onLeave: board.filter((r) => r.state === "ON_LEAVE").length,
    unknown: board.filter((r) => r.state === "UNKNOWN").length,
    overdue: board.filter((r) => r.overdue).length,
  };
}

/** Per-day marks for a month, for the calendar view. */
export async function getMonthCalendar({ residentId, year, month }) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59));

  const events = await db.attendanceEvent.findMany({
    where: { residentId, occurredAt: { gte: start, lte: end } },
    orderBy: { occurredAt: "asc" },
    select: { id: true, type: true, occurredAt: true, correctsId: true },
  });

  const leaves = await db.leaveRequest.findMany({
    where: {
      residentId,
      status: { in: ["APPROVED", "IN_PROGRESS", "COMPLETED", "OVERDUE"] },
      fromDate: { lte: end },
      toDate: { gte: start },
    },
    select: { fromDate: true, toDate: true },
  });

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const today = startOfDay();

  const days = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayStart = new Date(Date.UTC(year, month - 1, day));
    const dayEnd = new Date(Date.UTC(year, month - 1, day, 23, 59, 59));

    const onLeave = leaves.some((l) => l.fromDate <= dayEnd && l.toDate >= dayStart);
    const dayEvents = events.filter((e) => e.occurredAt >= dayStart && e.occurredAt <= dayEnd);

    let mark;
    if (dayStart > today) mark = "future";
    else if (onLeave) mark = "leave";
    else if (dayEvents.length > 0) mark = "present";
    else mark = "absent";

    days.push({ day, mark, title: `${day} — ${mark}` });
  }

  return { days, startPad: new Date(Date.UTC(year, month - 1, 1)).getUTCDay() };
}
