import { z } from "zod";
import {
  cuid,
  isoDate,
  money,
  nonNegativeMoney,
  optionalIsoDate,
  optionalText,
  paymentMode,
  positiveMoney,
} from "@/lib/validation/common";

/* ==========================================================================
   BILLING VALIDATION

   Money is a decimal STRING throughout. It is never parsed into a JS number by
   these schemas, because doing so would round away paisa before the service
   layer ever sees the value.
   ========================================================================== */

export const chargeType = z.enum([
  "RENT",
  "DEPOSIT",
  "ADMISSION_FEE",
  "MEAL",
  "LAUNDRY",
  "UTILITY",
  "PENALTY",
  "FINE",
  "DAMAGE",
  "CUSTOM",
  "DISCOUNT",
]);

/** A line on a draft invoice. DISCOUNT lines are permission-gated in the action. */
export const invoiceItemSchema = z.object({
  chargeType,
  description: z.string().trim().min(2, "Describe the charge.").max(300),
  quantity: z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? String(v) : v.trim()))
    .refine((v) => /^\d{1,6}(\.\d{1,3})?$/.test(v), { message: "Quantity must be a positive number." })
    .default("1"),
  unitPrice: money,
  /* Subtracted from quantity x unitPrice. Never negative. */
  discountAmount: nonNegativeMoney.default("0.00"),
  taxable: z.boolean().default(false),
});

/* Kept as a plain object schema so it can be reused. `createInvoiceSchema`
   refines it; a refined schema in Zod 4 has no `.innerType()`, so composing
   from the refined version would throw at module load and take every billing
   action down with it. */
const invoiceBase = z
  .object({
    residentId: cuid.optional().or(z.literal("").transform(() => undefined)),
    stayId: cuid.optional().or(z.literal("").transform(() => undefined)),
    issueDate: isoDate,
    dueDate: isoDate,
    periodStart: optionalIsoDate,
    periodEnd: optionalIsoDate,
    /* Snapshotted onto the invoice so enabling VAT later cannot rewrite
       documents already issued. */
    taxRate: z
      .union([z.string(), z.number()])
      .transform((v) => (typeof v === "number" ? v.toFixed(2) : String(v).trim()))
      .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v), { message: "Tax rate must be a percentage." })
      .default("0.00"),
    notes: optionalText,
    terms: optionalText,
    items: z.array(invoiceItemSchema).min(1, "An invoice needs at least one line."),
    /* Issue immediately, or leave as an editable draft. */
    issueNow: z.boolean().default(false),
  })
  ;

export const createInvoiceSchema = invoiceBase.refine((data) => data.dueDate >= data.issueDate, {
  message: "The due date cannot be before the issue date.",
  path: ["dueDate"],
});

export const updateDraftInvoiceSchema = invoiceBase.partial().extend({
  invoiceId: cuid,
  items: z.array(invoiceItemSchema).min(1, "An invoice needs at least one line.").optional(),
});

export const issueInvoiceSchema = z.object({ invoiceId: cuid });

export const voidInvoiceSchema = z.object({
  invoiceId: cuid,
  reason: z.string().trim().min(5, "Record why this invoice is being voided.").max(500),
});

export const creditNoteSchema = z.object({
  invoiceId: cuid,
  reason: z.string().trim().min(5, "Record why credit is being issued.").max(500),
  /* Omit to credit the full outstanding balance. */
  amount: positiveMoney.optional(),
});

/* --------------------------------------------------------------------------
   Payments
   -------------------------------------------------------------------------- */

/** How a payment is spread across invoices. Empty = auto-allocate oldest first. */
export const allocationSchema = z.object({
  invoiceId: cuid,
  amount: positiveMoney,
  installmentId: cuid.optional().or(z.literal("").transform(() => undefined)),
});

export const recordPaymentSchema = z.object({
  idempotencyKey: z.uuid(),
  residentId: cuid,
  amount: positiveMoney,
  mode: paymentMode.default("CASH"),
  paidAt: isoDate,
  referenceNo: optionalText,
  bankName: optionalText,
  proofFileId: cuid.optional().or(z.literal("").transform(() => undefined)),
  notes: optionalText,
  /* Explicit allocations, or empty to let the service apply the money to the
     oldest open invoices first. */
  allocations: z.array(allocationSchema).max(50).default([]),
}).refine(data => data.mode === "CASH" || Boolean(data.referenceNo?.trim()), {
  path: ["referenceNo"], message: "Enter the noncash transaction reference.",
});

export const reversePaymentSchema = z.object({
  idempotencyKey: z.uuid(),
  paymentId: cuid,
  reason: z.string().trim().min(5, "Record why this receipt is being reversed.").max(500),
});

export const refundSchema = z.object({
  idempotencyKey: z.uuid(),
  residentId: cuid,
  amount: positiveMoney,
  reason: z.string().trim().min(5, "Record why money is being refunded.").max(500),
  mode: paymentMode.default("CASH"),
  paymentId: cuid,
});

export const approveRefundSchema = z.object({
  idempotencyKey: z.uuid(),
  refundId: cuid,
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: optionalText,
  referenceNo: optionalText,
});

/* --------------------------------------------------------------------------
   Payment plans
   -------------------------------------------------------------------------- */

export const paymentPlanSchema = z
  .object({
    invoiceId: cuid,
    type: z.enum(["ONE_SHOT", "INSTALLMENT"]).default("ONE_SHOT"),
    installmentCount: z.coerce.number().int().min(1).max(24).default(1),
    firstDueDate: isoDate,
    /* Explicit amounts must reconcile exactly; empty splits evenly. */
    amounts: z.array(positiveMoney).max(24).default([]),
  })
  .refine((data) => data.type === "ONE_SHOT" || data.installmentCount >= 2, {
    message: "An instalment plan needs at least two instalments.",
    path: ["installmentCount"],
  });

export const waiveInstallmentSchema = z.object({
  installmentId: cuid,
  reason: z.string().trim().min(5, "Record why this instalment is being waived.").max(500),
});

/* --------------------------------------------------------------------------
   Recurring billing
   -------------------------------------------------------------------------- */

export const runRecurringSchema = z.object({
  /* The month being billed, as any date inside it. */
  periodStart: isoDate,
  dueDate: isoDate,
  /* Preview without writing. */
  dryRun: z.boolean().default(true),
  hostelId: cuid.optional().or(z.literal("").transform(() => undefined)),
});

/* --------------------------------------------------------------------------
   Expenses and vendors
   -------------------------------------------------------------------------- */

export const expenseSchema = z.object({
  vendorId: cuid.optional().or(z.literal("").transform(() => undefined)),
  category: z.string().trim().min(2, "Pick a category.").max(60),
  description: z.string().trim().min(2, "Describe the expense.").max(300),
  amount: positiveMoney,
  taxAmount: nonNegativeMoney.default("0.00"),
  expenseDate: isoDate,
  notes: optionalText,
  invoiceFileId: cuid.optional().or(z.literal("").transform(() => undefined)),
});

export const approveExpenseSchema = z.object({
  expenseId: cuid,
  decision: z.enum(["APPROVED", "REJECTED"]),
  reason: optionalText,
});

export const payExpenseSchema = z.object({
  expenseId: cuid,
  paidAt: isoDate,
  paymentMode,
  referenceNo: optionalText,
});

export const vendorSchema = z.object({
  name: z.string().trim().min(2, "Name the vendor.").max(160),
  code: z.string().trim().min(2, "Give a short code.").max(20).toUpperCase(),
  category: optionalText,
  contactPerson: optionalText,
  phone: z
    .string()
    .trim()
    .transform((raw) => raw.replace(/[\s\-()]/g, "").replace(/^\+?977/, ""))
    .refine((digits) => digits === "" || /^\d{7,10}$/.test(digits), {
      message: "Enter a valid Nepali phone number.",
    })
    .transform((digits) => (digits ? `+977${digits}` : undefined))
    .optional(),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").optional().or(z.literal("").transform(() => undefined)),
  panNo: z
    .string()
    .trim()
    .regex(/^\d{9}$/, "A Nepal PAN/VAT number is 9 digits.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  isVatRegistered: z.boolean().default(false),
  creditDays: z.coerce.number().int().min(0).max(180).default(0),
  notes: optionalText,
});
