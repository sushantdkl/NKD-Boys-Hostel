import { contactPhone } from "@/server/inquiries/rules";
import { z } from "zod";
import {
  bloodGroup,
  checkbox,
  cuid,
  gender,
  identificationType,
  isoDate,
  nepaliPhoneLoose,
  nonNegativeMoney,
  optionalEmail,
  optionalIsoDate,
  optionalText,
  positiveMoney,
  NEPAL_PROVINCES,
} from "@/lib/validation/common";

/* ==========================================================================
   ADMISSION & RESIDENT VALIDATION

   One schema per wizard step, plus a composed schema for the final commit. The
   wizard validates a step at a time for instant feedback; the server action
   re-validates the WHOLE payload with `admissionSchema` before it writes
   anything, because per-step client validation is not evidence of anything.
   ========================================================================== */

const optionalString = (max = 160) =>
  z.string().trim().max(max).optional().or(z.literal("").transform(() => undefined));

// --- 1. Personal ----------------------------------------------------------

export const personalSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the resident's full name.").max(120),
  type: z.enum(["LONG_STAY", "SHORT_STAY_GUEST"]).default("LONG_STAY"),
  gender: gender.default("MALE"),
  dateOfBirth: optionalIsoDate,
  bloodGroup: bloodGroup.optional().or(z.literal("").transform(() => undefined)),
  nationality: optionalString(60),
  phone: contactPhone,
  alternatePhone: contactPhone.optional().or(z.literal("").transform(() => undefined)),
  email: optionalEmail,
  emergencyContactName: optionalString(120),
  emergencyContactPhone: contactPhone.optional().or(z.literal("").transform(() => undefined)),
  emergencyContactRelation: optionalString(60),
  institutionName: optionalString(160),
  institutionCourse: optionalString(120),
  institutionYear: optionalString(40),
  institutionPhone: nepaliPhoneLoose.optional().or(z.literal("").transform(() => undefined)),
  photoFileId: cuid.optional().or(z.literal("").transform(() => undefined)),
  notes: optionalText,
});

// --- 2. Addresses ---------------------------------------------------------

const addressShape = z.object({
  country: z.string().trim().max(60).default("Nepal"),
  province: z.enum(NEPAL_PROVINCES).optional().or(z.literal("").transform(() => undefined)),
  district: optionalString(80),
  municipality: optionalString(120),
  ward: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "Ward is a number, e.g. 10.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  tole: optionalString(120),
  houseNumber: optionalString(40),
  landmark: optionalString(160),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{5}$/, "Postal code is 5 digits.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const addressesSchema = z.object({
  permanent: addressShape,
  current: addressShape,
  /* Ticking "same as permanent" copies rather than leaving current blank, so
     the record stays readable without knowing the form's state. */
  currentSameAsPermanent: checkbox.default(false),
});

// --- 3. Guardian ----------------------------------------------------------

export const guardianSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the guardian's name.").max(120),
  relation: z.string().trim().min(2, "State the relationship.").max(60),
  phone: contactPhone,
  alternatePhone: contactPhone.optional().or(z.literal("").transform(() => undefined)),
  email: optionalEmail,
  occupation: optionalString(120),
  identificationType: identificationType.optional().or(z.literal("").transform(() => undefined)),
  identificationNumber: optionalString(60),
  address: addressShape.optional(),
});

// --- 4. Identification ----------------------------------------------------

export const identificationSchema = z.object({
  identificationType,
  identificationNumber: z.string().trim().min(3, "Enter the document number.").max(60)
    .regex(/[\p{L}\p{N}]/u, "Enter the document number."),
  issuedDate: optionalIsoDate,
  issuedDistrict: optionalString(80),
  expiryDate: optionalIsoDate,
  /* File ids come from a prior upload; the wizard never posts bytes inline. */
  documentFileIds: z.array(cuid).max(10).default([]),
});

// --- 5. Allocation --------------------------------------------------------

export const allocationSchema = z.object({
  hostelId: cuid,
  bedId: cuid,
});

// --- 6. Meals -------------------------------------------------------------

export const mealSchema = z.object({
  mealPlanId: cuid.optional().or(z.literal("").transform(() => undefined)),
  optOutBreakfast: checkbox.default(false),
  optOutLunch: checkbox.default(false),
  optOutSnacks: checkbox.default(false),
  optOutDinner: checkbox.default(false),
});

// --- 7. Stay & agreement --------------------------------------------------

export const staySchema = z
  .object({
    admissionDate: isoDate,
    plannedEndDate: optionalIsoDate,
    monthlyRent: positiveMoney,
    securityDeposit: nonNegativeMoney.default("0.00"),
    admissionFee: nonNegativeMoney.default("0.00"),
    billingDay: z.coerce.number().int().min(1, "Between 1 and 28.").max(28, "Between 1 and 28.").default(1),
    agreementNotes: optionalText,
    agreementFileId: cuid.optional().or(z.literal("").transform(() => undefined)),
  })
  .refine((data) => !data.plannedEndDate || data.plannedEndDate >= data.admissionDate, {
    message: "The planned end date cannot be before the admission date.",
    path: ["plannedEndDate"],
  });

// --- 9. Billing & payment schedule ---------------------------------------

export const paymentPlanSchema = z
  .object({
    type: z.enum(["ONE_SHOT", "INSTALLMENT"]).default("ONE_SHOT"),
    installmentCount: z.coerce.number().int().min(1).max(24).default(1),
    firstDueDate: isoDate,
    /* Explicit per-installment amounts. Left empty, the service splits evenly
       and puts the rounding remainder on the first installment so the ladder
       reconciles to the invoice exactly. */
    amounts: z.array(positiveMoney).max(24).default([]),
  })
  .refine((data) => data.type === "ONE_SHOT" || data.installmentCount >= 2, {
    message: "An installment plan needs at least two installments.",
    path: ["installmentCount"],
  });

// --- Duplicate review (FR-RES-007) ----------------------------------------

export const matchSchema = z.object({
  personal: personalSchema.pick({ phone: true, alternatePhone: true, email: true }),
  identification: identificationSchema.pick({ identificationType: true, identificationNumber: true }),
});

const resolutionSchema = z.object({
  /* Readmit this matching profile. */
  residentId: cuid.optional(),
  /* Remaining matches, confirmed as different people. */
  distinct: z.object({
    residentIds: z.array(cuid).min(1).max(100),
    reason: z.string().trim().min(5, "Say how you confirmed they are different people.").max(500),
  }).optional(),
});

// --- Composed admission payload ------------------------------------------

export const admissionSchema = z.object({
  inquiry: z.object({ id: z.uuid(), version: z.number().int().positive(), requestId: z.uuid() }).optional(),
  resolution: resolutionSchema.optional(),
  personal: personalSchema,
  addresses: addressesSchema,
  guardian: guardianSchema,
  identification: identificationSchema,
  allocation: allocationSchema,
  meals: mealSchema,
  stay: staySchema,
  billing: paymentPlanSchema,
});

// --- Checkout -------------------------------------------------------------

export const checkoutSchema = z.object({
  stayId: cuid,
  checkoutDate: isoDate,
  remarks: z.string().trim().min(5, "Record why the resident is leaving.").max(2000),
  proofFileId: cuid.optional().or(z.literal("").transform(() => undefined)),
  /* How an outstanding balance is being handled. RECOVER expects the money to
     have been collected already; CONTINUE_WITH_DUE is permission-gated. */
  outstandingHandling: z.enum(["NONE", "RECOVER", "CONTINUE_WITH_DUE"]).default("NONE"),
  /* Housekeeping state to leave the bed in. */
  bedStatusAfter: z.enum(["DIRTY", "BED_STRIPPED", "AVAILABLE", "MAINTENANCE_REQUIRED"]).default("BED_STRIPPED"),
});

// --- Bed / room operations -----------------------------------------------

export const bedStatusSchema = z.object({
  bedId: cuid,
  status: z.enum(["AVAILABLE", "DIRTY", "BED_STRIPPED", "MAINTENANCE_REQUIRED", "OUT_OF_SERVICE"]),
  notes: optionalText,
});

export const transferSchema = z.object({
  stayId: cuid,
  toBedId: cuid,
  effectiveFrom: isoDate,
  reason: z.string().trim().min(3, "Give a reason for the transfer.").max(500),
});
