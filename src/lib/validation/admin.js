import { z } from "zod";
import {
  cuid,
  gender,
  identificationType,
  isoDate,
  nepaliPhone,
  nonNegativeMoney,
  optionalEmail,
  optionalIsoDate,
  optionalText,
  paymentMode,
  positiveMoney,
  NEPAL_PROVINCES,
} from "@/lib/validation/common";

/* ==========================================================================
   STAFF, USERS & SETTINGS VALIDATION
   ========================================================================== */

const optionalString = (max = 160) =>
  z.string().trim().max(max).optional().or(z.literal("").transform(() => undefined));

/* --------------------------------------------------------------------------
   Staff
   -------------------------------------------------------------------------- */

export const staffSchema = z.object({
  hostelId: cuid,
  fullName: z.string().trim().min(2, "Enter their full name.").max(120),
  designation: z.string().trim().min(2, "What is their job?").max(80),
  department: optionalString(60),
  gender: gender.optional().or(z.literal("").transform(() => undefined)),
  dateOfBirth: optionalIsoDate,
  phone: nepaliPhone,
  email: optionalEmail,
  identificationType: identificationType.optional().or(z.literal("").transform(() => undefined)),
  identificationNumber: optionalString(60),
  province: z.enum(NEPAL_PROVINCES).optional().or(z.literal("").transform(() => undefined)),
  district: optionalString(80),
  municipality: optionalString(120),
  ward: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "Ward is a number.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  tole: optionalString(120),
  joinedOn: isoDate,
  monthlySalary: positiveMoney,
  panNo: z
    .string()
    .trim()
    .regex(/^\d{9}$/, "A Nepal PAN is 9 digits.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  bankName: optionalString(120),
  bankAccountNo: optionalString(40),
  emergencyContactName: optionalString(120),
  emergencyContactPhone: nepaliPhone.optional().or(z.literal("").transform(() => undefined)),
  notes: optionalText,
});

export const staffStatusSchema = z.object({
  staffId: cuid,
  status: z.enum(["ACTIVE", "ON_LEAVE", "SUSPENDED", "RESIGNED", "TERMINATED"]),
  resignedOn: optionalIsoDate,
  reason: optionalText,
});

export const shiftSchema = z.object({
  staffId: cuid,
  name: z.string().trim().min(2, "Name the shift.").max(60),
  startsAt: z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM."),
  endsAt: z.string().trim().regex(/^\d{2}:\d{2}$/, "Use HH:MM."),
  /* 0 = Sunday, matching the console's week grid. */
  weekdays: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Pick at least one day.").max(7),
  effectiveFrom: isoDate,
  effectiveTo: optionalIsoDate,
  notes: optionalText,
});

export const staffAttendanceSchema = z.object({
  staffId: cuid,
  date: isoDate,
  status: z.enum(["PRESENT", "ABSENT", "HALF_DAY", "ON_LEAVE", "HOLIDAY", "WEEKLY_OFF"]),
  minutesWorked: z.coerce.number().int().min(0).max(1440).optional(),
  remarks: optionalText,
});

export const staffLeaveSchema = z
  .object({
    staffId: cuid,
    leaveType: z.string().trim().min(2, "What kind of leave?").max(60),
    reason: z.string().trim().min(3, "Give a reason.").max(1000),
    fromDate: isoDate,
    toDate: isoDate,
    isPaid: z.boolean().default(true),
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "The end date cannot be before the start date.",
    path: ["toDate"],
  });

export const staffLeaveDecisionSchema = z.object({
  staffLeaveId: cuid,
  decision: z.enum(["APPROVED", "REJECTED"]),
  decisionRemarks: optionalText,
});

export const payrollSchema = z
  .object({
    staffId: cuid,
    periodStart: isoDate,
    periodEnd: isoDate,
    allowances: nonNegativeMoney.default("0.00"),
    overtime: nonNegativeMoney.default("0.00"),
    deductions: nonNegativeMoney.default("0.00"),
    ssfDeduction: nonNegativeMoney.default("0.00"),
    taxDeduction: nonNegativeMoney.default("0.00"),
    notes: optionalText,
  })
  .refine((data) => data.periodEnd >= data.periodStart, {
    message: "The period end cannot be before its start.",
    path: ["periodEnd"],
  });

export const payrollDecisionSchema = z.object({
  payrollId: cuid,
  decision: z.enum(["APPROVED", "PAID", "CANCELLED"]),
  paymentMode: paymentMode.optional(),
  referenceNo: optionalText,
});

/* --------------------------------------------------------------------------
   Users & roles
   -------------------------------------------------------------------------- */

/* Wall-clock time in the hostel's time zone; blank clears the bound. */
const accessBound = z.union([z.literal("").transform(() => null), z.null(),
  z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a valid date and time.")]).optional();

export const userSchema = z.object({
  accessStartsAt: accessBound,
  accessEndsAt: accessBound,
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  fullName: z.string().trim().min(2, "Enter their name.").max(120),
  phone: nepaliPhone.optional().or(z.literal("").transform(() => undefined)),
  roleId: cuid,
  /* Set by an admin; the user must change it on first sign-in. */
  temporaryPassword: z.string().min(10, "Use at least 10 characters.").max(200),
  staffId: cuid.optional().or(z.literal("").transform(() => undefined)),
});

export const userUpdateSchema = z.object({
  accessStartsAt: accessBound,
  accessEndsAt: accessBound,
  userId: cuid,
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: nepaliPhone.optional().or(z.literal("").transform(() => undefined)),
  roleId: cuid.optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]).optional(),
});

export const resetPasswordSchema = z.object({
  userId: cuid,
  temporaryPassword: z.string().min(10, "Use at least 10 characters.").max(200),
});

export const revokeSessionSchema = z.object({
  sessionId: cuid,
  reason: optionalText,
});

export const roleSchema = z.object({
  name: z.string().trim().min(2, "Name the role.").max(80),
  code: z.string().trim().min(2, "Give a short code.").max(30).toUpperCase(),
  description: optionalText,
});

export const rolePermissionsSchema = z.object({
  roleId: cuid,
  permissionCodes: z.array(z.string().trim().min(1).max(80)).max(200),
});

/* --------------------------------------------------------------------------
   Settings
   -------------------------------------------------------------------------- */

export const settingSchema = z.object({
  key: z.string().trim().min(2).max(120),
  value: z.string().trim().max(2000),
});

export const settingsBatchSchema = z.object({
  settings: z.array(settingSchema).min(1, "Nothing to save.").max(80),
  approvalReference: z.string().trim().max(120).optional(),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Name the organisation.").max(160),
  legalName: optionalString(160),
  panNo: z
    .string()
    .trim()
    .regex(/^\d{9}$/, "A Nepal PAN/VAT number is 9 digits.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  vatNo: optionalString(30),
  regNo: optionalString(60),
  email: optionalEmail,
  phone: nepaliPhone.optional().or(z.literal("").transform(() => undefined)),
  province: z.enum(NEPAL_PROVINCES).optional().or(z.literal("").transform(() => undefined)),
  district: optionalString(80),
  municipality: optionalString(120),
  ward: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "Ward is a number.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  tole: optionalString(120),
  vatRate: z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? v.toFixed(2) : String(v).trim()))
    .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v), { message: "VAT rate must be a percentage." })
    .default("13.00"),
});

/* --------------------------------------------------------------------------
   Reports
   -------------------------------------------------------------------------- */

export const reportSchema = z.object({
  report: z.enum([
    "occupancy",
    "vacancies",
    "admissions",
    "checkouts",
    "residents",
    "attendance",
    "leave",
    "rent-expected",
    "collections",
    "overdue",
    "payments",
    "expenses",
    "vendors",
    "inventory",
    "damaged-assets",
    "complaints",
    "maintenance",
    "meal-counts",
    "staff",
  ]),
  from: optionalIsoDate,
  to: optionalIsoDate,
});
