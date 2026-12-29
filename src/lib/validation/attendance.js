import { z } from "zod";
import { cuid, isoDate, isoDateTime, optionalIsoDate, optionalText } from "@/lib/validation/common";

/* ==========================================================================
   ATTENDANCE, LEAVE & MESS VALIDATION

   Attendance is event-sourced: every schema here describes something that
   HAPPENED at a point in time, never a state to be overwritten. There is
   deliberately no "update attendance" schema, because the database refuses
   such an update anyway - a mistake is corrected by appending a correction.
   ========================================================================== */

export const attendanceEventType = z.enum([
  "IN",
  "OUT",
  "LEAVE_STARTED",
  "LEAVE_ENDED",
  "MANUAL_CORRECTION",
]);

export const attendanceSource = z.enum(["MANUAL", "BIOMETRIC", "QR_SCAN", "IMPORT", "SYSTEM"]);

/** Records a resident moving in or out. */
export const recordEventSchema = z.object({
  residentId: cuid,
  type: z.enum(["IN", "OUT"]),
  occurredAt: isoDateTime,
  source: attendanceSource.default("MANUAL"),
  remarks: optionalText,
});

/**
 * Appends a correction against an earlier event.
 * The original is never touched; this is the only way to fix a mistake.
 */
export const correctEventSchema = z.object({
  correctsId: cuid,
  residentId: cuid,
  occurredAt: isoDateTime,
  remarks: z.string().trim().min(5, "Explain what was wrong with the original reading.").max(1000),
});

/** Bulk in/out for a roll call. */
export const bulkEventSchema = z.object({
  residentIds: z.array(cuid).min(1, "Pick at least one resident.").max(200),
  type: z.enum(["IN", "OUT"]),
  occurredAt: isoDateTime,
  remarks: optionalText,
});

/* --------------------------------------------------------------------------
   Leave
   -------------------------------------------------------------------------- */

export const leaveRequestSchema = z
  .object({
    residentId: cuid,
    fromDate: isoDate,
    toDate: isoDate,
    reason: z.string().trim().min(5, "Say why the leave is being taken.").max(1000),
    expectedReturnAt: z
      .string()
      .trim()
      .optional()
      .or(z.literal("").transform(() => undefined)),
    applicationFileId: cuid.optional().or(z.literal("").transform(() => undefined)),
    remarks: optionalText,
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "The return date cannot be before the departure date.",
    path: ["toDate"],
  });

export const leaveDecisionSchema = z.object({
  leaveRequestId: cuid,
  decision: z.enum(["APPROVED", "REJECTED"]),
  decisionRemarks: optionalText,
});

export const leaveReturnSchema = z.object({
  leaveRequestId: cuid,
  returnedAt: isoDateTime,
  remarks: optionalText,
});

export const leaveCancelSchema = z.object({
  leaveRequestId: cuid,
  reason: z.string().trim().min(3, "Give a reason.").max(500),
});

/* --------------------------------------------------------------------------
   Mess
   -------------------------------------------------------------------------- */

export const mealType = z.enum(["BREAKFAST", "LUNCH", "SNACKS", "DINNER"]);

export const mealPlanSchema = z.object({
  name: z.string().trim().min(2, "Name the plan.").max(80),
  code: z.string().trim().min(2, "Give a short code.").max(20).toUpperCase(),
  includesBreakfast: z.boolean().default(true),
  includesLunch: z.boolean().default(true),
  includesSnacks: z.boolean().default(false),
  includesDinner: z.boolean().default(true),
  monthlyCharge: z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? v.toFixed(2) : v.trim()))
    .refine((v) => /^\d{1,12}(\.\d{1,2})?$/.test(v), { message: "Enter a valid amount." })
    .transform((v) => Number(v).toFixed(2)),
  perMealCharge: z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? v.toFixed(2) : String(v).trim()))
    .refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v), { message: "Enter a valid amount." })
    .transform((v) => (v === "" ? undefined : Number(v).toFixed(2)))
    .optional(),
  description: optionalText,
});

export const subscriptionSchema = z.object({
  residentId: cuid,
  mealPlanId: cuid,
  startDate: isoDate,
  optOutBreakfast: z.boolean().default(false),
  optOutLunch: z.boolean().default(false),
  optOutSnacks: z.boolean().default(false),
  optOutDinner: z.boolean().default(false),
});

export const subscriptionChangeSchema = z.object({
  subscriptionId: cuid,
  status: z.enum(["ACTIVE", "PAUSED", "CANCELLED"]).optional(),
  optOutBreakfast: z.boolean().optional(),
  optOutLunch: z.boolean().optional(),
  optOutSnacks: z.boolean().optional(),
  optOutDinner: z.boolean().optional(),
  endDate: optionalIsoDate,
});

export const menuPlanSchema = z.object({
  date: isoDate,
  mealType,
  items: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  description: optionalText,
  notes: optionalText,
});

export const recordServedSchema = z.object({
  menuPlanId: cuid,
  servedCount: z.coerce.number().int().min(0).max(2000),
  notes: optionalText,
});
