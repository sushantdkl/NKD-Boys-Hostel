import { z } from "zod";

/* ==========================================================================
   SHARED VALIDATION PRIMITIVES

   Nepal-oriented by design: +977 phone numbers, Nepali address structure,
   Citizenship / Passport identification, Nepal PAN. There is deliberately no
   Aadhaar, no +91 default and no INR.

   These schemas run on the server. The same schemas may be imported by client
   forms for instant feedback, but passing client-side is never sufficient:
   every route handler and server action re-validates.
   ========================================================================== */

// --------------------------------------------------------------------------
// Identity and contact
// --------------------------------------------------------------------------

/** Nepali mobile numbers are 10 digits starting 97/98; landlines are 7-9 digits. */
const NEPAL_MOBILE = /^9[678]\d{8}$/;

/**
 * Accepts `9841234567`, `+9779841234567`, `977-9841234567`, `984-123-4567`
 * and normalises all of them to E.164: `+9779841234567`.
 */
export const nepaliPhone = z
  .string()
  .trim()
  .transform((raw) => raw.replace(/[\s\-()]/g, ""))
  .transform((raw) => raw.replace(/^\+?977/, ""))
  .refine((digits) => NEPAL_MOBILE.test(digits), {
    message: "Enter a valid Nepali mobile number, e.g. 9841234567.",
  })
  .transform((digits) => `+977${digits}`);

/** Landline or mobile, for institutions and vendors. */
export const nepaliPhoneLoose = z
  .string()
  .trim()
  .transform((raw) => raw.replace(/[\s\-()]/g, ""))
  .transform((raw) => raw.replace(/^\+?977/, ""))
  .refine((digits) => /^\d{7,10}$/.test(digits), {
    message: "Enter a valid Nepali phone number.",
  })
  .transform((digits) => `+977${digits}`);

export const optionalPhone = nepaliPhone.optional().or(z.literal("").transform(() => undefined));

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address.");

export const optionalEmail = email.optional().or(z.literal("").transform(() => undefined));

/** Nepal PAN / VAT is a 9-digit number. */
export const nepalPan = z
  .string()
  .trim()
  .regex(/^\d{9}$/, "A Nepal PAN/VAT number is 9 digits.");

export const optionalPan = nepalPan.optional().or(z.literal("").transform(() => undefined));

// --------------------------------------------------------------------------
// Money
// --------------------------------------------------------------------------

/**
 * Money crossing the wire is a STRING, and stays a string all the way into
 * a PostgreSQL numeric column. Parsing it into a JS number would silently lose
 * precision on values a hostel actually bills.
 */
export const money = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === "number" ? value.toFixed(2) : value.trim()))
  .refine((value) => /^-?\d{1,12}(\.\d{1,2})?$/.test(value), {
    message: "Enter an amount with at most two decimal places.",
  })
  .transform((value) => Number(value).toFixed(2));

/** Money that must not be negative: rents, deposits, payments. */
export const positiveMoney = money.refine((value) => Number(value) > 0, {
  message: "Amount must be greater than zero.",
});

export const nonNegativeMoney = money.refine((value) => Number(value) >= 0, {
  message: "Amount cannot be negative.",
});

// --------------------------------------------------------------------------
// Dates
// --------------------------------------------------------------------------

/**
 * Dates are stored in AD. BS is display-only, so the wire format is a plain
 * `YYYY-MM-DD` AD date and conversion never happens in the database layer.
 */
export const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the date picker (YYYY-MM-DD).")
  .transform((value) => new Date(`${value}T00:00:00.000Z`))
  .refine((date) => !Number.isNaN(date.getTime()), { message: "That is not a real date." });

export const optionalIsoDate = isoDate.optional().or(z.literal("").transform(() => undefined));

export const isoDateTime = z
  .string()
  .trim()
  .transform((value) => new Date(value))
  .refine((date) => !Number.isNaN(date.getTime()), { message: "That is not a valid date and time." });

// --------------------------------------------------------------------------
// Address (Nepal)
// --------------------------------------------------------------------------

export const NEPAL_PROVINCES = [
  "Koshi",
  "Madhesh",
  "Bagmati",
  "Gandaki",
  "Lumbini",
  "Karnali",
  "Sudurpashchim",
];

export const nepaliAddress = z.object({
  country: z.string().trim().default("Nepal"),
  province: z.enum(NEPAL_PROVINCES).optional(),
  district: z.string().trim().max(80).optional(),
  municipality: z.string().trim().max(120).optional(),
  ward: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "Ward is a number, e.g. 10.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  tole: z.string().trim().max(120).optional(),
  houseNumber: z.string().trim().max(40).optional(),
  landmark: z.string().trim().max(160).optional(),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "Postal code is 5 digits.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

// --------------------------------------------------------------------------
// Enums mirrored from the SQL schema
// --------------------------------------------------------------------------

export const identificationType = z.enum([
  "CITIZENSHIP",
  "PASSPORT",
  "NATIONAL_ID",
  "DRIVING_LICENSE",
  "VOTER_ID",
  "COLLEGE_ID",
  "BIRTH_CERTIFICATE",
  "OTHER",
]);

export const gender = z.enum(["MALE", "FEMALE", "OTHER"]);

export const paymentMode = z.enum(["CASH", "BANK", "QR", "CARD", "ONLINE", "CHEQUE", "OTHER"]);

export const priority = z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]);

export const bloodGroup = z.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]);

// --------------------------------------------------------------------------
// Common shapes
// --------------------------------------------------------------------------

/**
 * A boolean that survives an HTML form.
 *
 * `z.coerce.boolean()` is a trap here: it is `Boolean(value)`, so the string
 * "false" becomes TRUE and "0" becomes TRUE. Worse, an unchecked checkbox is
 * not submitted at all, so a field that should read false arrives as undefined
 * and an `.optional()` schema silently skips the update - meaning a toggle can
 * be switched on but never off.
 *
 * This accepts what forms and JSON actually send, and treats a missing value as
 * false rather than "leave unchanged".
 */
export const checkbox = z
  .union([z.boolean(), z.string(), z.number(), z.undefined(), z.null()])
  .transform((value) => {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value !== 0;
    if (value == null) return false;
    const text = value.trim().toLowerCase();
    return text === "true" || text === "on" || text === "1" || text === "yes";
  });

export const cuid = z.string().trim().min(1, "Required.").max(40);

export const shortText = z.string().trim().min(1, "Required.").max(160);
export const longText = z.string().trim().min(1, "Required.").max(4000);
export const optionalText = z
  .string()
  .trim()
  .max(4000)
  .optional()
  .or(z.literal("").transform(() => undefined));

/** Standard list query: page, size, search, sort. */
export const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
  q: z.string().trim().max(160).optional(),
  sort: z.string().trim().max(60).optional(),
  dir: z.enum(["asc", "desc"]).default("desc"),
});

/** Inclusive date range used by every report. */
export const dateRange = z
  .object({ from: optionalIsoDate, to: optionalIsoDate })
  .refine((range) => !range.from || !range.to || range.to >= range.from, {
    message: "The end date cannot be before the start date.",
    path: ["to"],
  });

// --------------------------------------------------------------------------
// Helpers
// --------------------------------------------------------------------------

/**
 * Parses `data` or throws a ZodError, which `toFailure` turns into a 422 with
 * per-field messages. Use at the top of every server action / route handler.
 */
export function parseOrThrow(schema, data) {
  return schema.parse(data);
}

/** Turns a FormData into a plain object, keeping multi-value fields as arrays. */
export function formDataToObject(formData) {
  const result = {};
  for (const [key, value] of formData.entries()) {
    if (key in result) {
      result[key] = Array.isArray(result[key]) ? [...result[key], value] : [result[key], value];
    } else {
      result[key] = value;
    }
  }
  return result;
}
