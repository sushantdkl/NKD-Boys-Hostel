import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { conflict, notFound, ruleViolation } from "@/server/result";
import { stockMovementSchema } from "@/lib/validation/operations";
import { add, compare, multiply, percentOf, subtract, sum, ZERO } from "@/server/money";

/* ==========================================================================
   INVENTORY & ASSETS

   Two different things live here, and they behave differently on purpose:

     STOCK   consumables held by QUANTITY. `quantityOnHand` is maintained in
             the same transaction as the StockMovement that changes it, and
             every movement records the balance it produced, so the running
             total can always be reconciled against the ledger.

     ASSETS  individually tracked items. Damage NEVER deletes an asset: it
             moves to DAMAGED and gains a DamageReport. Writing one off sets a
             status and a reason; the row stays, because "we used to own four
             of these and one broke" is information worth keeping.
   ========================================================================== */

const OUTWARD = new Set(["ISSUE_OUT", "WASTAGE", "TRANSFER"]);

function startOfToday() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/* --------------------------------------------------------------------------
   Stock
   -------------------------------------------------------------------------- */

export async function listStock({ kitchenOnly } = {}) {
  const items = await db.stockItem.findMany({
    where: { isActive: true, ...(kitchenOnly ? { isKitchenItem: true } : {}) },
    orderBy: { name: "asc" },
    include: {
      movements: { orderBy: { occurredAt: "desc" }, take: 1, select: { occurredAt: true, type: true } },
      _count: { select: { movements: true } },
    },
  });

  return items.map((i) => ({
    id: i.id,
    code: i.code,
    name: i.name,
    category: i.category,
    unit: i.unit,
    quantityOnHand: String(i.quantityOnHand),
    reorderLevel: String(i.reorderLevel),
    lastUnitCost: i.lastUnitCost ? String(i.lastUnitCost) : null,
    isKitchenItem: i.isKitchenItem,
    belowReorder: Number(i.quantityOnHand) <= Number(i.reorderLevel),
    movementCount: i._count.movements,
    lastMovementAt: i.movements[0]?.occurredAt ?? null,
    lastMovementType: i.movements[0]?.type ?? null,
  }));
}

export async function getStockLedger(stockItemId, { limit = 100 } = {}) {
  const item = await db.stockItem.findUnique({ where: { id: stockItemId } });
  if (!item) return null;

  const movements = await db.stockMovement.findMany({
    where: { stockItemId },
    orderBy: { occurredAt: "desc" },
    take: limit,
    include: { vendor: { select: { name: true } }, recordedBy: { select: { fullName: true } } },
  });

  return {
    item: {
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      quantityOnHand: String(item.quantityOnHand),
      reorderLevel: String(item.reorderLevel),
    },
    movements: movements.map((m) => ({
      id: m.id,
      type: m.type,
      quantity: String(m.quantity),
      balanceAfter: String(m.balanceAfter),
      unitCost: m.unitCost ? String(m.unitCost) : null,
      reference: m.reference,
      notes: m.notes,
      occurredAt: m.occurredAt,
      vendorName: m.vendor?.name ?? null,
      recordedByName: m.recordedBy?.fullName ?? null,
    })),
  };
}

export async function createStockItem(input, session) {
  const organizationId = session.user.organizationId;

  const existing = await db.stockItem.findUnique({
    where: { organizationId_code: { organizationId, code: input.code } },
  });
  if (existing) throw ruleViolation(`A stock item with code ${input.code} already exists.`);

  return db.transaction(async (tx) => {
    const item = await tx.stockItem.create({
      data: {
        organizationId,
        code: input.code,
        name: input.name,
        category: input.category,
        unit: input.unit,
        reorderLevel: input.reorderLevel,
        isKitchenItem: input.isKitchenItem,
      },
    });
    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "StockItem",
      entityId: item.id,
      summary: `Added stock item ${item.name} (${item.code})`,
    });
    return item;
  });
}

/**
 * Records a stock movement and moves `quantityOnHand` with it.
 *
 * Both happen in one transaction, and the resulting balance is written onto the
 * movement, so the running total can always be checked against the ledger.
 */
export async function recordStockMovement(raw, session) {
  const input = stockMovementSchema.parse(raw);
  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "StockItem" WHERE id = ${input.stockItemId} FOR UPDATE`;
    const item = await tx.stockItem.findFirst({ where: { id: input.stockItemId, organizationId: session.user.organizationId, isActive: true } });
    if (!item) throw notFound("Stock item");

    const onHand = String(item.quantityOnHand);
    const delta = OUTWARD.has(input.type) ? `-${input.quantity}` : input.quantity;
    const [balance] = await tx.sql`SELECT (${onHand}::numeric + ${delta}::numeric)::text AS value`;
    const balanceAfter = balance.value;

    if (balanceAfter.startsWith("-")) {
      throw ruleViolation(
        `Only ${onHand} ${item.unit} of ${item.name} are in stock; ${input.quantity} cannot be taken out.`
      );
    }

    const movement = await tx.stockMovement.create({
      data: {
        stockItemId: item.id,
        type: input.type,
        quantity: input.quantity,
        unitCost: input.unitCost ?? null,
        balanceAfter,
        vendorId: input.vendorId ?? null,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        recordedById: session.user.id,
      },
    });

    await tx.stockItem.update({
      where: { id: item.id },
      data: {
        quantityOnHand: balanceAfter,
        ...(input.unitCost && input.type === "PURCHASE_IN" ? { lastUnitCost: input.unitCost } : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "StockItem",
      entityId: item.id,
      summary: `${input.type.toLowerCase().replace(/_/g, " ")} ${input.quantity} ${item.unit} of ${item.name} (now ${balanceAfter})`,
      metadata: { type: input.type, quantity: input.quantity, balanceAfter },
    });

    return { movement, balanceAfter };
  });
}

/* --------------------------------------------------------------------------
   Assets
   -------------------------------------------------------------------------- */

export async function listAssets({ status, categoryId } = {}) {
  const assets = await db.asset.findMany({
    where: { ...(status ? { status } : {}), ...(categoryId ? { assetCategoryId: categoryId } : {}) },
    orderBy: [{ status: "asc" }, { code: "asc" }],
    include: {
      assetCategory: { select: { id: true, name: true, code: true } },
      vendor: { select: { name: true } },
      allocations: {
        where: { releasedAt: null },
        include: {
          room: { select: { number: true } },
          bed: { select: { label: true, room: { select: { number: true } } } },
        },
      },
      damageReports: {
        where: { resolution: "PENDING" },
        select: { id: true, severity: true, description: true },
      },
    },
  });

  return assets.map((a) => {
    const allocation = a.allocations[0] ?? null;
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      status: a.status,
      condition: a.condition,
      serialNumber: a.serialNumber,
      unitCost: a.unitCost ? String(a.unitCost) : null,
      purchaseDate: a.purchaseDate,
      warrantyUntil: a.warrantyUntil,
      categoryId: a.assetCategory.id,
      categoryName: a.assetCategory.name,
      vendorName: a.vendor?.name ?? null,
      location: allocation
        ? allocation.bed
          ? `Room ${allocation.bed.room.number} · bed ${allocation.bed.label}`
          : `Room ${allocation.room?.number ?? "—"}`
        : null,
      allocationId: allocation?.id ?? null,
      openDamage: a.damageReports[0] ?? null,
      writtenOffReason: a.writtenOffReason,
    };
  });
}

export async function getAssetSummary() {
  const [byStatus, categories, openDamage] = await Promise.all([
    db.asset.groupBy({ by: ["status"], _count: true }),
    db.assetCategory.count({ where: { isActive: true } }),
    db.damageReport.count({ where: { resolution: "PENDING" } }),
  ]);

  const count = (status) => byStatus.find((r) => r.status === status)?._count ?? 0;

  return {
    total: byStatus.reduce((t, r) => t + r._count, 0),
    inStore: count("IN_STORE"),
    allocated: count("ALLOCATED"),
    damaged: count("DAMAGED"),
    underMaintenance: count("UNDER_MAINTENANCE"),
    writtenOff: count("WRITTEN_OFF"),
    categories,
    openDamage,
  };
}

/** Creates one tracked record per unit, each with its own code. */
export async function createAssets(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const category = await tx.assetCategory.findUnique({ where: { id: input.assetCategoryId } });
    if (!category) throw notFound("Asset category");

    const created = [];
    for (let i = 0; i < input.quantity; i += 1) {
      const code = await nextNumber(tx, { organizationId, key: SequenceKey.ASSET });
      created.push(
        await tx.asset.create({
          data: {
            code,
            assetCategoryId: category.id,
            vendorId: input.vendorId ?? null,
            name: input.name,
            status: "IN_STORE",
            condition: input.condition,
            serialNumber: input.quantity === 1 ? (input.serialNumber ?? null) : null,
            purchaseDate: input.purchaseDate ?? null,
            deliveryDate: input.deliveryDate ?? null,
            unitCost: input.unitCost ?? null,
            warrantyUntil: input.warrantyUntil ?? null,
            notes: input.notes ?? null,
          },
        })
      );
    }

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Asset",
      summary: `Added ${input.quantity} x ${input.name} to ${category.name}`,
      metadata: { quantity: input.quantity, codes: created.map((a) => a.code) },
    });

    return created;
  });
}

export async function allocateAsset(input, session) {
  return db.transaction(async (tx) => {
    const asset = await tx.asset.findUnique({
      where: { id: input.assetId },
      include: { allocations: { where: { releasedAt: null }, select: { id: true } } },
    });
    if (!asset) throw notFound("Asset");
    if (asset.status === "WRITTEN_OFF") throw ruleViolation(`${asset.name} has been written off.`);
    if (asset.status === "DAMAGED") throw ruleViolation(`${asset.name} is damaged and awaiting a decision.`);
    if (asset.allocations.length > 0) throw conflict(`${asset.name} is already allocated somewhere.`);

    let roomId = input.roomId ?? null;
    if (input.bedId) {
      const bed = await tx.bed.findUnique({ where: { id: input.bedId }, select: { roomId: true } });
      if (!bed) throw notFound("Bed");
      roomId = bed.roomId;
    }

    const allocation = await tx.assetAllocation.create({
      data: {
        assetId: asset.id,
        roomId,
        bedId: input.bedId ?? null,
        notes: input.notes ?? null,
        allocatedById: session.user.id,
      },
      include: { room: { select: { number: true } }, bed: { select: { label: true } } },
    });

    await tx.asset.update({ where: { id: asset.id }, data: { status: "ALLOCATED" } });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "Asset",
      entityId: asset.id,
      summary: `Allocated ${asset.name} (${asset.code}) to room ${allocation.room?.number ?? "—"}${
        allocation.bed ? `, bed ${allocation.bed.label}` : ""
      }`,
    });

    return allocation;
  });
}

export async function releaseAsset(input, session) {
  return db.transaction(async (tx) => {
    const asset = await tx.asset.findUnique({
      where: { id: input.assetId },
      include: { allocations: { where: { releasedAt: null }, take: 1 } },
    });
    if (!asset) throw notFound("Asset");
    const allocation = asset.allocations[0];
    if (!allocation) throw ruleViolation(`${asset.name} is not currently allocated.`);

    await tx.assetAllocation.update({
      where: { id: allocation.id },
      data: { releasedAt: new Date(), releaseReason: input.reason },
    });
    await tx.asset.update({ where: { id: asset.id }, data: { status: "IN_STORE" } });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "Asset",
      entityId: asset.id,
      summary: `Returned ${asset.name} (${asset.code}) to store`,
      metadata: { reason: input.reason },
    });

    return { assetId: asset.id };
  });
}

/**
 * Reports damage.
 * The asset is NOT deleted - it moves to DAMAGED and keeps its history, its
 * allocation record and its purchase details.
 */
export async function reportDamage(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const asset = await tx.asset.findUnique({ where: { id: input.assetId } });
    if (!asset) throw notFound("Asset");
    if (asset.status === "WRITTEN_OFF") throw ruleViolation(`${asset.name} has already been written off.`);

    const open = await tx.damageReport.findFirst({
      where: { assetId: asset.id, resolution: "PENDING" },
      select: { code: true },
    });
    if (open) throw ruleViolation(`${asset.name} already has an open damage report (${open.code}).`);

    const code = await nextNumber(tx, { organizationId, key: SequenceKey.DAMAGE });

    const report = await tx.damageReport.create({
      data: {
        code,
        assetId: asset.id,
        residentId: input.residentId ?? null,
        severity: input.severity,
        description: input.description,
        estimatedCost: input.estimatedCost ?? null,
        reportedById: session.user.id,
        ...(input.imageFileIds.length
          ? { images: { connect: input.imageFileIds.map((id) => ({ id })) } }
          : {}),
      },
    });

    await tx.asset.update({
      where: { id: asset.id },
      data: {
        status: "DAMAGED",
        condition: input.severity === "TOTAL_LOSS" ? "UNUSABLE" : input.severity === "SEVERE" ? "POOR" : "FAIR",
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "DamageReport",
      entityId: report.id,
      summary: `Reported ${input.severity.toLowerCase().replace(/_/g, " ")} damage to ${asset.name} (${asset.code})`,
      metadata: { code, severity: input.severity, residentId: input.residentId ?? null },
    });

    return report;
  });
}

/**
 * Decides what happens to a damaged asset.
 *
 * REPAIR schedules a RepairRecord, REPLACE returns it to store as unusable and
 * WRITE_OFF retires it - none of which delete anything. A charge against the
 * responsible resident is recorded on the report for billing to pick up.
 */
export async function resolveDamage(input, session) {
  return db.transaction(async (tx) => {
    const report = await tx.damageReport.findUnique({
      where: { id: input.damageReportId },
      include: { asset: true, resident: { select: { fullName: true } } },
    });
    if (!report) throw notFound("Damage report");
    if (report.resolution !== "PENDING") {
      throw ruleViolation(`Damage report ${report.code} has already been resolved as ${report.resolution.toLowerCase()}.`);
    }

    await tx.damageReport.update({
      where: { id: report.id },
      data: {
        resolution: input.resolution,
        resolutionNotes: input.resolutionNotes,
        chargedAmount: input.chargedAmount ?? null,
        resolvedAt: new Date(),
      },
    });

    if (input.resolution === "REPAIR") {
      await tx.repairRecord.create({
        data: {
          assetId: report.assetId,
          damageReportId: report.id,
          status: "SCHEDULED",
          description: input.resolutionNotes,
          scheduledFor: input.scheduledFor ?? null,
          cost: input.cost ?? null,
          technician: input.technician ?? null,
        },
      });
      await tx.asset.update({ where: { id: report.assetId }, data: { status: "UNDER_MAINTENANCE" } });
    } else if (input.resolution === "REPLACE") {
      await tx.asset.update({
        where: { id: report.assetId },
        data: { status: "WRITTEN_OFF", condition: "UNUSABLE", writtenOffAt: new Date(), writtenOffReason: "Replaced after damage" },
      });
    } else {
      await tx.asset.update({
        where: { id: report.assetId },
        data: { status: "WRITTEN_OFF", writtenOffAt: new Date(), writtenOffReason: input.resolutionNotes },
      });
    }

    /* Free the allocation, so the bed map and asset list agree. */
    if (input.resolution !== "REPAIR") {
      await tx.assetAllocation.updateMany({
        where: { assetId: report.assetId, releasedAt: null },
        data: { releasedAt: new Date(), releaseReason: `Damage ${report.code}: ${input.resolution.toLowerCase()}` },
      });
    }

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "DamageReport",
      entityId: report.id,
      summary:
        `Damage ${report.code} on ${report.asset.name} resolved as ${input.resolution.toLowerCase().replace(/_/g, " ")}` +
        (input.chargedAmount ? `, Rs. ${input.chargedAmount} charged to ${report.resident?.fullName ?? "the resident"}` : ""),
      metadata: { resolution: input.resolution, chargedAmount: input.chargedAmount ?? null },
    });

    return { damageReportId: report.id, resolution: input.resolution };
  });
}

export async function listDamageReports({ resolution } = {}) {
  const reports = await db.damageReport.findMany({
    where: resolution ? { resolution } : {},
    orderBy: [{ resolution: "asc" }, { reportedAt: "desc" }],
    include: {
      asset: { select: { id: true, code: true, name: true, status: true } },
      resident: { select: { id: true, code: true, fullName: true } },
      reportedBy: { select: { fullName: true } },
      repairs: { select: { id: true, status: true, scheduledFor: true, cost: true } },
    },
  });

  return reports.map((r) => ({
    id: r.id,
    code: r.code,
    severity: r.severity,
    resolution: r.resolution,
    description: r.description,
    reportedAt: r.reportedAt,
    resolvedAt: r.resolvedAt,
    resolutionNotes: r.resolutionNotes,
    estimatedCost: r.estimatedCost ? String(r.estimatedCost) : null,
    chargedAmount: r.chargedAmount ? String(r.chargedAmount) : null,
    assetId: r.asset.id,
    assetCode: r.asset.code,
    assetName: r.asset.name,
    assetStatus: r.asset.status,
    residentId: r.resident?.id ?? null,
    residentName: r.resident?.fullName ?? null,
    reportedByName: r.reportedBy?.fullName ?? null,
    repair: r.repairs[0] ?? null,
  }));
}

/* --------------------------------------------------------------------------
   Purchase orders
   -------------------------------------------------------------------------- */

export async function listPurchaseOrders() {
  const orders = await db.purchaseOrder.findMany({
    orderBy: { orderDate: "desc" },
    include: {
      vendor: { select: { id: true, name: true, code: true } },
      items: true,
      createdBy: { select: { fullName: true } },
      _count: { select: { items: true } },
    },
  });

  return orders.map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    settlementStatus: o.settlementStatus,
    orderDate: o.orderDate,
    expectedDeliveryDate: o.expectedDeliveryDate,
    deliveredAt: o.deliveredAt,
    subtotal: String(o.subtotal),
    taxTotal: String(o.taxTotal),
    grandTotal: String(o.grandTotal),
    amountPaid: String(o.amountPaid),
    outstanding: subtract(String(o.grandTotal), String(o.amountPaid)),
    vendorId: o.vendor.id,
    vendorName: o.vendor.name,
    itemCount: o._count.items,
    createdByName: o.createdBy?.fullName ?? null,
    items: o.items.map((i) => ({
      id: i.id,
      description: i.description,
      quantity: String(i.quantity),
      receivedQuantity: String(i.receivedQuantity),
      unit: i.unit,
      unitCost: String(i.unitCost),
      lineTotal: String(i.lineTotal),
      stockItemId: i.stockItemId,
      assetCategoryId: i.assetCategoryId,
    })),
  }));
}

export async function createPurchaseOrder(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const vendor = await tx.vendor.findUnique({ where: { id: input.vendorId } });
    if (!vendor) throw notFound("Vendor");

    const lines = input.items.map((item) => ({
      ...item,
      lineTotal: multiply(item.unitCost, Number(item.quantity)),
    }));
    const subtotal = sum(lines.map((l) => l.lineTotal));
    const taxTotal = Number(input.taxRate) > 0 ? percentOf(subtotal, Number(input.taxRate)) : ZERO;
    const grandTotal = add(subtotal, taxTotal);

    const number = await nextNumber(tx, { organizationId, key: SequenceKey.PURCHASE_ORDER });

    const order = await tx.purchaseOrder.create({
      data: {
        number,
        vendorId: vendor.id,
        status: "ISSUED",
        settlementStatus: "UNPAID",
        orderDate: input.orderDate,
        expectedDeliveryDate: input.expectedDeliveryDate ?? null,
        subtotal,
        taxRate: input.taxRate,
        taxTotal,
        grandTotal,
        amountPaid: ZERO,
        notes: input.notes ?? null,
        createdById: session.user.id,
        items: {
          create: lines.map((l) => ({
            stockItemId: l.stockItemId ?? null,
            assetCategoryId: l.assetCategoryId ?? null,
            description: l.description,
            quantity: l.quantity,
            receivedQuantity: "0",
            unit: l.unit,
            unitCost: l.unitCost,
            lineTotal: l.lineTotal,
          })),
        },
      },
      include: { items: true },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "PurchaseOrder",
      entityId: order.id,
      summary: `Raised purchase order ${number} to ${vendor.name} for Rs. ${grandTotal}`,
      metadata: { grandTotal, lines: lines.length },
    });

    return order;
  });
}

/**
 * Receives a delivery.
 *
 * This is the point the brief is specific about: receiving must actually move
 * inventory. Stock lines create a PURCHASE_IN movement (which updates
 * quantityOnHand), and asset lines create individually tracked Asset records.
 */
export async function receivePurchaseOrder(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "PurchaseOrder" WHERE id = ${input.purchaseOrderId} FOR UPDATE`;
    const order = await tx.purchaseOrder.findUnique({
      where: { id: input.purchaseOrderId },
      include: { items: true, vendor: { select: { name: true } } },
    });
    if (!order) throw notFound("Purchase order");
    if (order.status === "CANCELLED") throw ruleViolation(`Purchase order ${order.number} was cancelled.`);
    if (order.status === "RECEIVED") throw ruleViolation(`Purchase order ${order.number} has already been received in full.`);

    const stockIds = order.items.map(item => item.stockItemId).filter(Boolean);
    await tx.sql`SELECT id FROM "StockItem" WHERE id = ANY(${stockIds}) ORDER BY id FOR UPDATE`;
    const requested = new Map(input.received.map((r) => [r.itemId, r.quantity]));
    const summary = { stockMovements: 0, assetsCreated: 0 };

    for (const item of order.items) {
      const outstanding = subtract(String(item.quantity), String(item.receivedQuantity));
      if (compare(outstanding, ZERO) <= 0) continue;

      const asked = requested.has(item.id) ? requested.get(item.id) : outstanding;
      if (compare(asked, ZERO) <= 0) continue;
      if (compare(asked, outstanding) > 0) {
        throw ruleViolation(
          `Only ${outstanding} ${item.unit} of "${item.description}" are still outstanding on ${order.number}.`
        );
      }

      if (item.stockItemId) {
        const stockItem = await tx.stockItem.findUniqueOrThrow({ where: { id: item.stockItemId } });
        const balanceAfter = add(String(stockItem.quantityOnHand), asked);

        await tx.stockMovement.create({
          data: {
            stockItemId: stockItem.id,
            type: "PURCHASE_IN",
            quantity: asked,
            unitCost: String(item.unitCost),
            balanceAfter,
            vendorId: order.vendorId,
            purchaseOrderId: order.id,
            reference: order.number,
            recordedById: session.user.id,
          },
        });
        await tx.stockItem.update({
          where: { id: stockItem.id },
          data: { quantityOnHand: balanceAfter, lastUnitCost: String(item.unitCost) },
        });
        summary.stockMovements += 1;
      }

      if (item.assetCategoryId) {
        const units = Math.round(Number(asked));
        for (let i = 0; i < units; i += 1) {
          const code = await nextNumber(tx, { organizationId, key: SequenceKey.ASSET });
          await tx.asset.create({
            data: {
              code,
              assetCategoryId: item.assetCategoryId,
              vendorId: order.vendorId,
              purchaseOrderId: order.id,
              name: item.description,
              status: "IN_STORE",
              condition: "NEW",
              purchaseDate: order.orderDate,
              deliveryDate: input.deliveredAt,
              unitCost: String(item.unitCost),
            },
          });
          summary.assetsCreated += 1;
        }
      }

      await tx.purchaseOrderItem.update({
        where: { id: item.id },
        data: { receivedQuantity: add(String(item.receivedQuantity), asked) },
      });
    }

    const refreshed = await tx.purchaseOrderItem.findMany({ where: { purchaseOrderId: order.id } });
    const fullyReceived = refreshed.every((i) => compare(String(i.receivedQuantity), String(i.quantity)) >= 0);
    const anyReceived = refreshed.some((i) => compare(String(i.receivedQuantity), ZERO) > 0);

    await tx.purchaseOrder.update({
      where: { id: order.id },
      data: {
        status: fullyReceived ? "RECEIVED" : anyReceived ? "PARTIALLY_RECEIVED" : order.status,
        deliveredAt: fullyReceived ? input.deliveredAt : order.deliveredAt,
        notes: input.notes ?? order.notes,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "PurchaseOrder",
      entityId: order.id,
      summary:
        `Received ${fullyReceived ? "all of" : "part of"} purchase order ${order.number} from ${order.vendor.name}` +
        ` (${summary.stockMovements} stock line(s), ${summary.assetsCreated} asset(s))`,
      metadata: summary,
    });

    return { ...summary, fullyReceived };
  });
}

export async function createAssetCategory(input, session) {
  const organizationId = session.user.organizationId;

  const existing = await db.assetCategory.findUnique({
    where: { organizationId_code: { organizationId, code: input.code } },
  });
  if (existing) throw ruleViolation(`A category with code ${input.code} already exists.`);

  return db.transaction(async (tx) => {
    const category = await tx.assetCategory.create({
      data: {
        organizationId,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        usefulLifeMonths: input.usefulLifeMonths ?? null,
      },
    });
    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "AssetCategory",
      entityId: category.id,
      summary: `Added asset category ${category.name}`,
    });
    return category;
  });
}

export async function getInventorySummary() {
  const [assets, stock] = await Promise.all([getAssetSummary(), listStock({})]);
  return {
    assets,
    stockItems: stock.length,
    lowStock: stock.filter((s) => s.belowReorder).length,
    stockValue: stock.reduce(
      (total, s) => add(total, s.lastUnitCost ? multiply(s.lastUnitCost, Number(s.quantityOnHand)) : ZERO),
      ZERO
    ),
  };
}

export { startOfToday };
