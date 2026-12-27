"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/server/auth";
import { ok, toFailure, notFound } from "@/lib/server/result";
import { cuid } from "@/lib/validation/common";
import {
  allocateAssetSchema,
  assetCategorySchema,
  assetSchema,
  complaintSchema,
  complaintTransitionSchema,
  damageReportSchema,
  generateDailyTasksSchema,
  housekeepingTaskSchema,
  housekeepingTransitionSchema,
  laundryInvoiceSchema,
  laundryOrderSchema,
  laundryStatusSchema,
  maintenanceSchema,
  maintenanceTransitionSchema,
  purchaseOrderSchema,
  receiveOrderSchema,
  releaseAssetSchema,
  resolveDamageSchema,
  stockItemSchema,
  stockMovementSchema,
} from "@/lib/validation/operations";
import {
  allocateAsset,
  createAssetCategory,
  createAssets,
  createPurchaseOrder,
  createStockItem,
  getStockLedger,
  receivePurchaseOrder,
  recordStockMovement,
  releaseAsset,
  reportDamage,
  resolveDamage,
} from "@/lib/server/inventory/service";
import {
  createComplaint,
  createHousekeepingTask,
  createLaundryOrder,
  createMaintenance,
  generateDailyTasks,
  invoiceLaundry,
  transitionComplaint,
  transitionHousekeeping,
  transitionLaundry,
  transitionMaintenance,
} from "@/lib/server/operations/service";

function refresh() {
  revalidatePath("/admin/inventory");
  revalidatePath("/admin/housekeeping");
  revalidatePath("/admin/laundry");
  revalidatePath("/admin/notices");
  revalidatePath("/admin/rooms");
  revalidatePath("/admin");
}

/* --------------------------------------------------------------------------
   Stock
   -------------------------------------------------------------------------- */

export async function createStockItemAction(payload) {
  try {
    const session = await requirePermission("inventory.stock.manage");
    const item = await createStockItem(stockItemSchema.parse(payload), session);
    refresh();
    return ok({ id: item.id, code: item.code, name: item.name });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function recordStockMovementAction(payload) {
  try {
    const session = await requirePermission("inventory.stock.manage");
    const result = await recordStockMovement(stockMovementSchema.parse(payload), session);
    refresh();
    return ok({ balanceAfter: result.balanceAfter });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function stockLedgerAction(stockItemId) {
  try {
    await requirePermission("inventory.stock.view");
    const ledger = await getStockLedger(cuid.parse(stockItemId));
    if (!ledger) throw notFound("Stock item");
    return ok(ledger);
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Assets
   -------------------------------------------------------------------------- */

export async function createAssetsAction(payload) {
  try {
    const session = await requirePermission("inventory.asset.manage");
    const created = await createAssets(assetSchema.parse(payload), session);
    refresh();
    return ok({ count: created.length, codes: created.map((a) => a.code) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function createAssetCategoryAction(payload) {
  try {
    const session = await requirePermission("inventory.asset.manage");
    const category = await createAssetCategory(assetCategorySchema.parse(payload), session);
    refresh();
    return ok({ id: category.id, name: category.name });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function allocateAssetAction(payload) {
  try {
    const session = await requirePermission("inventory.asset.manage");
    await allocateAsset(allocateAssetSchema.parse(payload), session);
    refresh();
    return ok({ allocated: true });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function releaseAssetAction(payload) {
  try {
    const session = await requirePermission("inventory.asset.manage");
    await releaseAsset(releaseAssetSchema.parse(payload), session);
    refresh();
    return ok({ released: true });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function reportDamageAction(payload) {
  try {
    const session = await requirePermission("inventory.damage.report");
    const report = await reportDamage(damageReportSchema.parse(payload), session);
    refresh();
    return ok({ id: report.id, code: report.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function resolveDamageAction(payload) {
  try {
    const session = await requirePermission("inventory.damage.resolve");
    const result = await resolveDamage(resolveDamageSchema.parse(payload), session);
    refresh();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Purchase orders
   -------------------------------------------------------------------------- */

export async function createPurchaseOrderAction(payload) {
  try {
    const session = await requirePermission("accounts.po.manage");
    const order = await createPurchaseOrder(purchaseOrderSchema.parse(payload), session);
    refresh();
    return ok({ id: order.id, number: order.number, grandTotal: String(order.grandTotal) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function receivePurchaseOrderAction(payload) {
  try {
    const session = await requirePermission("accounts.po.manage");
    const result = await receivePurchaseOrder(receiveOrderSchema.parse(payload), session);
    refresh();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Complaints & maintenance
   -------------------------------------------------------------------------- */

export async function createComplaintAction(payload) {
  try {
    const session = await requirePermission("complaints.complaint.create");
    const complaint = await createComplaint(complaintSchema.parse(payload), session);
    refresh();
    return ok({ id: complaint.id, code: complaint.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function transitionComplaintAction(payload) {
  try {
    const session = await requirePermission("complaints.complaint.manage");
    const complaint = await transitionComplaint(complaintTransitionSchema.parse(payload), session);
    refresh();
    return ok({ id: complaint.id, status: complaint.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function createMaintenanceAction(payload) {
  try {
    const session = await requirePermission("maintenance.request.manage");
    const request = await createMaintenance(maintenanceSchema.parse(payload), session);
    refresh();
    return ok({ id: request.id, code: request.code });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function transitionMaintenanceAction(payload) {
  try {
    const session = await requirePermission("maintenance.request.manage");
    const request = await transitionMaintenance(maintenanceTransitionSchema.parse(payload), session);
    refresh();
    return ok({ id: request.id, status: request.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Housekeeping
   -------------------------------------------------------------------------- */

export async function createHousekeepingTaskAction(payload) {
  try {
    const session = await requirePermission("housekeeping.task.manage");
    const task = await createHousekeepingTask(housekeepingTaskSchema.parse(payload), session);
    refresh();
    return ok({ id: task.id });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function generateDailyTasksAction(payload) {
  try {
    const session = await requirePermission("housekeeping.task.manage");
    const result = await generateDailyTasks(generateDailyTasksSchema.parse(payload), session);
    refresh();
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function transitionHousekeepingAction(payload) {
  try {
    const input = housekeepingTransitionSchema.parse(payload);
    /* Verifying somebody else's work is a separate authority from doing it. */
    const session = await requirePermission(
      input.status === "VERIFIED" ? "housekeeping.task.verify" : "housekeeping.task.manage"
    );
    const task = await transitionHousekeeping(input, session);
    refresh();
    return ok({ id: task.id, status: task.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

/* --------------------------------------------------------------------------
   Laundry
   -------------------------------------------------------------------------- */

export async function createLaundryOrderAction(payload) {
  try {
    const session = await requirePermission("laundry.order.manage");
    const order = await createLaundryOrder(laundryOrderSchema.parse(payload), session);
    refresh();
    return ok({ id: order.id, code: order.code, totalAmount: String(order.totalAmount) });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function transitionLaundryAction(payload) {
  try {
    const session = await requirePermission("laundry.order.manage");
    const order = await transitionLaundry(laundryStatusSchema.parse(payload), session);
    refresh();
    return ok({ id: order.id, status: order.status });
  } catch (error) {
    return toFailure(error).body;
  }
}

export async function invoiceLaundryAction(payload) {
  try {
    /* Billing laundry raises a real invoice, so it needs billing authority - not
       just the authority to run the laundry. */
    const session = await requirePermission("billing.invoice.issue");
    const result = await invoiceLaundry(laundryInvoiceSchema.parse(payload), session);
    refresh();
    revalidatePath("/admin/billing");
    return ok(result);
  } catch (error) {
    return toFailure(error).body;
  }
}
