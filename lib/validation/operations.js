import { z } from "zod";
import {
  cuid,
  isoDate,
  isoDateTime,
  money,
  nonNegativeMoney,
  optionalIsoDate,
  optionalText,
  positiveMoney,
  priority,
} from "@/lib/validation/common";

/* ==========================================================================
   OPERATIONS VALIDATION
   Inventory, assets, complaints, maintenance, housekeeping and laundry.
   ========================================================================== */

/* --------------------------------------------------------------------------
   Stock
   -------------------------------------------------------------------------- */

export const stockItemSchema = z.object({
  name: z.string().trim().min(2, "Name the item.").max(120),
  code: z.string().trim().min(2, "Give a short code.").max(20).toUpperCase(),
  category: z.string().trim().min(2, "Pick a category.").max(60),
  unit: z.string().trim().min(1).max(20).default("pcs"),
  reorderLevel: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d{1,9}(\.\d{1,3})?$/.test(v), { message: "Enter a quantity." })
    .default("0"),
  isKitchenItem: z.boolean().default(false),
});

export const stockMovementSchema = z.object({
  stockItemId: cuid,
  type: z.enum(["PURCHASE_IN", "ISSUE_OUT", "ADJUSTMENT", "RETURN", "WASTAGE", "TRANSFER"]),
  quantity: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d{1,9}(\.\d{1,3})?$/.test(v) && Number(v) > 0, {
      message: "Quantity must be greater than zero.",
    }),
  unitCost: positiveMoney.optional().or(z.literal("").transform(() => undefined)),
  vendorId: cuid.optional().or(z.literal("").transform(() => undefined)),
  reference: optionalText,
  notes: optionalText,
});

/* --------------------------------------------------------------------------
   Assets
   -------------------------------------------------------------------------- */

export const assetCategorySchema = z.object({
  name: z.string().trim().min(2, "Name the category.").max(120),
  code: z.string().trim().min(2, "Give a short code.").max(20).toUpperCase(),
  description: optionalText,
  usefulLifeMonths: z.coerce.number().int().min(1).max(600).optional(),
});

export const assetSchema = z.object({
  assetCategoryId: cuid,
  name: z.string().trim().min(2, "Name the asset.").max(120),
  /* How many identical items to create. Each gets its own tracked record. */
  quantity: z.coerce.number().int().min(1).max(200).default(1),
  vendorId: cuid.optional().or(z.literal("").transform(() => undefined)),
  serialNumber: optionalText,
  purchaseDate: optionalIsoDate,
  deliveryDate: optionalIsoDate,
  unitCost: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
  warrantyUntil: optionalIsoDate,
  condition: z.enum(["NEW", "GOOD", "FAIR", "POOR", "UNUSABLE"]).default("NEW"),
  notes: optionalText,
});

export const allocateAssetSchema = z
  .object({
    assetId: cuid,
    roomId: cuid.optional().or(z.literal("").transform(() => undefined)),
    bedId: cuid.optional().or(z.literal("").transform(() => undefined)),
    notes: optionalText,
  })
  .refine((data) => data.roomId || data.bedId, {
    message: "Allocate the asset to a room or a bed.",
    path: ["roomId"],
  });

export const releaseAssetSchema = z.object({
  assetId: cuid,
  reason: z.string().trim().min(3, "Give a reason.").max(500),
});

export const damageReportSchema = z.object({
  assetId: cuid,
  residentId: cuid.optional().or(z.literal("").transform(() => undefined)),
  severity: z.enum(["MINOR", "MODERATE", "SEVERE", "TOTAL_LOSS"]).default("MINOR"),
  description: z.string().trim().min(5, "Describe the damage.").max(2000),
  estimatedCost: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
  imageFileIds: z.array(cuid).max(10).default([]),
});

export const resolveDamageSchema = z
  .object({
    damageReportId: cuid,
    resolution: z.enum(["REPAIR", "REPLACE", "WRITE_OFF"]),
    resolutionNotes: z.string().trim().min(3, "Say what was decided.").max(1000),
    /* Charged to the resident held responsible, when there is one. */
    chargedAmount: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
    cost: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
    scheduledFor: optionalIsoDate,
    technician: optionalText,
  })
  .refine((data) => data.resolution !== "REPAIR" || Boolean(data.scheduledFor), {
    message: "Say when the repair is scheduled.",
    path: ["scheduledFor"],
  });

/* --------------------------------------------------------------------------
   Purchase orders
   -------------------------------------------------------------------------- */

export const purchaseOrderItemSchema = z.object({
  stockItemId: cuid.optional().or(z.literal("").transform(() => undefined)),
  assetCategoryId: cuid.optional().or(z.literal("").transform(() => undefined)),
  description: z.string().trim().min(2, "Describe the line.").max(300),
  quantity: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d{1,9}(\.\d{1,3})?$/.test(v) && Number(v) > 0, { message: "Quantity must be greater than zero." }),
  unit: z.string().trim().max(20).default("pcs"),
  unitCost: money,
});

export const purchaseOrderSchema = z.object({
  vendorId: cuid,
  orderDate: isoDate,
  expectedDeliveryDate: optionalIsoDate,
  taxRate: z
    .union([z.string(), z.number()])
    .transform((v) => (typeof v === "number" ? v.toFixed(2) : String(v).trim()))
    .refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v), { message: "Tax rate must be a percentage." })
    .default("0.00"),
  notes: optionalText,
  items: z.array(purchaseOrderItemSchema).min(1, "A purchase order needs at least one line."),
});

export const receiveOrderSchema = z.object({
  purchaseOrderId: cuid,
  deliveredAt: isoDate,
  /* Per-line received quantities; omitted lines are received in full. */
  received: z
    .array(z.object({ itemId: cuid, quantity: z.union([z.string(), z.number()]).transform((v) => String(v)) }))
    .max(100)
    .default([]),
  notes: optionalText,
});

/* --------------------------------------------------------------------------
   Complaints & maintenance
   -------------------------------------------------------------------------- */

export const complaintCategory = z.enum([
  "ELECTRICAL",
  "PLUMBING",
  "FURNITURE",
  "CLEANLINESS",
  "INTERNET",
  "FOOD",
  "SECURITY",
  "NOISE",
  "STAFF",
  "OTHER",
]);

export const complaintSchema = z.object({
  hostelId: cuid,
  residentId: cuid.optional().or(z.literal("").transform(() => undefined)),
  roomId: cuid.optional().or(z.literal("").transform(() => undefined)),
  category: complaintCategory.default("OTHER"),
  priority: priority.default("MEDIUM"),
  title: z.string().trim().min(3, "Give it a short title.").max(160),
  description: z.string().trim().min(5, "Describe the problem.").max(4000),
  attachmentFileIds: z.array(cuid).max(10).default([]),
});

export const complaintTransitionSchema = z.object({
  complaintId: cuid,
  status: z.enum(["ASSIGNED", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED", "CANCELLED"]),
  assignedToId: cuid.optional().or(z.literal("").transform(() => undefined)),
  waitingReason: optionalText,
  resolution: optionalText,
  cost: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
});

export const maintenanceSchema = z.object({
  roomId: cuid.optional().or(z.literal("").transform(() => undefined)),
  complaintId: cuid.optional().or(z.literal("").transform(() => undefined)),
  origin: z.enum(["COMPLAINT", "ROOM_INSPECTION", "DAMAGED_FURNITURE", "HOUSEKEEPING", "MANUAL"]).default("MANUAL"),
  priority: priority.default("MEDIUM"),
  title: z.string().trim().min(3, "Give it a short title.").max(160),
  description: z.string().trim().min(5, "Describe the work.").max(4000),
  assignedToId: cuid.optional().or(z.literal("").transform(() => undefined)),
  scheduledFor: optionalIsoDate,
  estimatedCost: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
});

export const maintenanceTransitionSchema = z.object({
  maintenanceRequestId: cuid,
  status: z.enum(["SCHEDULED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"]),
  assignedToId: cuid.optional().or(z.literal("").transform(() => undefined)),
  scheduledFor: optionalIsoDate,
  onHoldReason: optionalText,
  resolution: optionalText,
  actualCost: nonNegativeMoney.optional().or(z.literal("").transform(() => undefined)),
});

/* --------------------------------------------------------------------------
   Housekeeping
   -------------------------------------------------------------------------- */

export const housekeepingTaskSchema = z.object({
  hostelId: cuid,
  roomId: cuid.optional().or(z.literal("").transform(() => undefined)),
  bedId: cuid.optional().or(z.literal("").transform(() => undefined)),
  type: z
    .enum(["DAILY_CLEAN", "DEEP_CLEAN", "BED_STRIP", "LINEN_CHANGE", "CHECKOUT_CLEAN", "INSPECTION"])
    .default("DAILY_CLEAN"),
  priority: priority.default("MEDIUM"),
  scheduledFor: isoDate,
  assignedToId: cuid.optional().or(z.literal("").transform(() => undefined)),
  notes: optionalText,
});

export const housekeepingTransitionSchema = z.object({
  taskId: cuid,
  status: z.enum(["ASSIGNED", "IN_PROGRESS", "COMPLETED", "VERIFIED", "SKIPPED"]),
  assignedToId: cuid.optional().or(z.literal("").transform(() => undefined)),
  skipReason: optionalText,
  notes: optionalText,
  /* Set the bed's housekeeping state when the clean is done. */
  bedStatusAfter: z
    .enum(["AVAILABLE", "DIRTY", "BED_STRIPPED", "MAINTENANCE_REQUIRED"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const generateDailyTasksSchema = z.object({
  hostelId: cuid,
  scheduledFor: isoDate,
  type: z.enum(["DAILY_CLEAN", "DEEP_CLEAN", "INSPECTION"]).default("DAILY_CLEAN"),
});

/* --------------------------------------------------------------------------
   Laundry
   -------------------------------------------------------------------------- */

export const laundryPriceSchema = z.object({
  name: z.string().trim().min(2, "Name the item.").max(120),
  code: z.string().trim().min(2, "Give a short code.").max(20).toUpperCase(),
  category: optionalText,
  unitPrice: positiveMoney,
  turnaroundHours: z.coerce.number().int().min(1).max(336).default(48),
});

export const laundryOrderSchema = z.object({
  residentId: cuid,
  items: z
    .array(
      z.object({
        itemPriceId: cuid.optional().or(z.literal("").transform(() => undefined)),
        description: z.string().trim().min(1, "Describe the item.").max(160),
        quantity: z.coerce.number().int().min(1).max(200).default(1),
        unitPrice: positiveMoney,
      })
    )
    .min(1, "Add at least one item."),
  notes: optionalText,
});

export const laundryStatusSchema = z.object({
  laundryOrderId: cuid,
  status: z.enum(["WASHING", "DRYING", "IRONING", "READY", "DELIVERED", "CANCELLED"]),
  notes: optionalText,
});

export const laundryInvoiceSchema = z.object({
  residentId: cuid,
  dueDate: isoDate,
});
