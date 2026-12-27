"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/server/auth";
import { ok, toFailure, notFound } from "@/lib/server/result";
import { cuid } from "@/lib/validation/common";
import {
  bulkEventSchema,
  correctEventSchema,
  leaveCancelSchema,
  leaveDecisionSchema,
  leaveRequestSchema,
  leaveReturnSchema,
  recordEventSchema,
} from "@/lib/validation/attendance";
import {
  cancelLeave,
  correctEvent,
  decideLeave,
  markOverdueLeave,
  recordBulkEvents,
  recordEvent,
  recordLeaveReturn,
  requestLeave,
} from "@/lib/server/attendance/mutations";
import { getMonthCalendar, getResidentAttendance } from "@/lib/server/attendance/queries";

function refresh() {
  revalidatePath("/admin/residents");
  revalidatePath("/admin/mess");
  revalidatePath("/admin");
}

export async function recordEventAction(payload) {
  try {
    const session = await requirePermission("attendance.event.record");
    const event = await recordEvent(recordEventSchema.parse(payload), session);
    refresh();
    return ok({ id: event.id, type: event.type, occurredAt: event.occurredAt });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function recordBulkEventsAction(payload) {
  try {
    const session = await requirePermission("attendance.event.record");
    const result = await recordBulkEvents(bulkEventSchema.parse(payload), session);
    refresh();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function correctEventAction(payload) {
  try {
    const session = await requirePermission("attendance.event.correct");
    const correction = await correctEvent(correctEventSchema.parse(payload), session);
    refresh();
    return ok({ id: correction.id });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function residentAttendanceAction(residentId) {
  try {
    await requirePermission("attendance.event.view");
    const detail = await getResidentAttendance(cuid.parse(residentId));
    if (!detail) throw notFound("Resident");
    return ok(detail);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function monthCalendarAction({ residentId, year, month }) {
  try {
    await requirePermission("attendance.event.view");
    return ok(await getMonthCalendar({ residentId: cuid.parse(residentId), year, month }));
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Leave
   -------------------------------------------------------------------------- */

export async function requestLeaveAction(payload) {
  try {
    const session = await requirePermission("attendance.leave.request");
    const leave = await requestLeave(leaveRequestSchema.parse(payload), session);
    refresh();
    return ok({ id: leave.id, code: leave.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function decideLeaveAction(payload) {
  try {
    const session = await requirePermission("attendance.leave.decide");
    const leave = await decideLeave(leaveDecisionSchema.parse(payload), session);
    refresh();
    return ok({ id: leave.id, status: leave.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function recordLeaveReturnAction(payload) {
  try {
    const session = await requirePermission("attendance.event.record");
    const leave = await recordLeaveReturn(leaveReturnSchema.parse(payload), session);
    refresh();
    return ok({ id: leave.id, status: leave.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function cancelLeaveAction(payload) {
  try {
    const session = await requirePermission("attendance.leave.decide");
    const leave = await cancelLeave(leaveCancelSchema.parse(payload), session);
    refresh();
    return ok({ id: leave.id, status: leave.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function markOverdueLeaveAction() {
  try {
    const session = await requirePermission("attendance.leave.decide");
    const count = await markOverdueLeave(session);
    refresh();
    return ok({ count });
  } catch (error) {
    return toFailure(error).body;
  }
}
