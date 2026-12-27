import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";

/* ==========================================================================
   OPERATIONS VERIFICATION
   Inventory, assets, complaints, maintenance, housekeeping and laundry.

   Run with: npm run db:verify-operations
   ========================================================================== */

const DAY = 86400000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const daysAhead = (n: number) => new Date(Date.now() + n * DAY);
const dayOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail = "") {
  if (condition) {
    console.log(`  ok    ${label}`);
    passed += 1;
  } else {
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ""}`);
    failed += 1;
  }
}

const paisa = (v: unknown) => Math.round(Number(v) * 100);
const eq = (a: unknown, b: unknown) => paisa(a) === paisa(b);

async function clearProbes() {
  await db.$executeRawUnsafe("SET session_replication_role = replica");
  await db.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "summary" LIKE '%Ops Probe%'`);

  const residents = await db.resident.findMany({ where: { fullName: { startsWith: "Ops " } }, select: { id: true } });
  const ids = residents.map((r) => r.id);

  await db.repairRecord.deleteMany({ where: { asset: { name: { startsWith: "Ops Probe" } } } });
  await db.damageReport.deleteMany({ where: { asset: { name: { startsWith: "Ops Probe" } } } });
  await db.assetAllocation.deleteMany({ where: { asset: { name: { startsWith: "Ops Probe" } } } });
  await db.asset.deleteMany({ where: { name: { startsWith: "Ops Probe" } } });
  await db.stockMovement.deleteMany({ where: { stockItem: { code: { startsWith: "OPSPROBE" } } } });
  await db.stockItem.deleteMany({ where: { code: { startsWith: "OPSPROBE" } } });
  await db.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { vendor: { code: { startsWith: "OPSPROBE" } } } } });
  await db.purchaseOrder.deleteMany({ where: { vendor: { code: { startsWith: "OPSPROBE" } } } });
  await db.vendor.deleteMany({ where: { code: { startsWith: "OPSPROBE" } } });
  await db.assetCategory.deleteMany({ where: { code: { startsWith: "OPSPROBE" } } });
  await db.maintenanceRequest.deleteMany({ where: { title: { startsWith: "Ops Probe" } } });
  await db.complaint.deleteMany({ where: { title: { startsWith: "Ops Probe" } } });
  await db.housekeepingTask.deleteMany({ where: { notes: { contains: "Ops Probe" } } });
  /* The generated daily round carries no notes, so it is cleared by the date
     the probe schedules it for. */
  await db.housekeepingTask.deleteMany({
    where: { type: "DAILY_CLEAN", scheduledFor: dayOnly(daysAhead(3)) },
  });

  if (ids.length) {
    await db.laundryOrderItem.deleteMany({ where: { laundryOrder: { residentId: { in: ids } } } });
    await db.laundryOrder.deleteMany({ where: { residentId: { in: ids } } });
    await db.invoiceItem.deleteMany({ where: { invoice: { residentId: { in: ids } } } });
    await db.invoice.deleteMany({ where: { residentId: { in: ids } } });
    await db.complaint.deleteMany({ where: { residentId: { in: ids } } });
    await db.damageReport.deleteMany({ where: { residentId: { in: ids } } });
    await db.resident.deleteMany({ where: { id: { in: ids } } });
  }
  await db.$executeRawUnsafe("SET session_replication_role = origin");
}

async function main() {
  console.log("Verifying operations.\n");
  await clearProbes();

  const inv = await import("../lib/server/inventory/service.js");
  const ops = await import("../lib/server/operations/service.js");

  const admin = await db.user.findFirstOrThrow({ include: { role: true } });
  const hostel = await db.hostel.findFirstOrThrow();
  const room = await db.room.findFirstOrThrow({ where: { status: "ACTIVE" }, include: { beds: true } });
  const session = {
    sessionId: "probe",
    user: { id: admin.id, fullName: admin.fullName, organizationId: admin.organizationId, role: admin.role },
    isSuperAdmin: true,
    permissions: new Set<string>(),
  } as never;

  const resident = await db.resident.create({
    data: { code: "OPS-P1", fullName: "Ops Probe Resident", phone: "+9779814000001", status: "ACTIVE" },
  });

  // ======================================================================
  console.log("STOCK LEDGER");
  const item = await inv.createStockItem(
    { name: "Ops Probe Rice", code: "OPSPROBE1", category: "Grains", unit: "kg", reorderLevel: "20", isKitchenItem: true } as never,
    session
  );
  check("a stock item starts at zero", eq((await db.stockItem.findUniqueOrThrow({ where: { id: item.id } })).quantityOnHand, "0"));

  const inbound = await inv.recordStockMovement(
    { stockItemId: item.id, type: "PURCHASE_IN", quantity: "50", unitCost: "95.00" } as never,
    session
  );
  check("receiving stock raises the balance", eq(inbound.balanceAfter, "50"), inbound.balanceAfter);

  const issued = await inv.recordStockMovement({ stockItemId: item.id, type: "ISSUE_OUT", quantity: "12" } as never, session);
  check("issuing stock lowers the balance", eq(issued.balanceAfter, "38"), issued.balanceAfter);

  let wentNegative = false;
  try {
    await inv.recordStockMovement({ stockItemId: item.id, type: "ISSUE_OUT", quantity: "999" } as never, session);
    wentNegative = true;
  } catch (error) {
    check("stock cannot be issued below zero", true, (error as Error).message.slice(0, 80));
  }
  if (wentNegative) check("stock cannot be issued below zero", false, "IT WAS ALLOWED");

  const ledger = await inv.getStockLedger(item.id);
  const lastBalance = ledger!.movements[0].balanceAfter;
  check("every movement records the balance it produced", eq(lastBalance, "38"), lastBalance);
  check(
    "the running total matches the ledger",
    eq(ledger!.item.quantityOnHand, lastBalance),
    `${ledger!.item.quantityOnHand} vs ${lastBalance}`
  );

  // ======================================================================
  console.log("\nASSETS");
  const category = await inv.createAssetCategory(
    { name: "Ops Probe Chairs", code: "OPSPROBE2", usefulLifeMonths: 60 } as never,
    session
  );
  const assets = await inv.createAssets(
    { assetCategoryId: category.id, name: "Ops Probe Study Chair", quantity: 3, unitCost: "3500.00", condition: "NEW" } as never,
    session
  );
  check("each unit gets its own tracked record", assets.length === 3, `${assets.length}`);
  check("each gets a unique sequenced code", new Set(assets.map((a) => a.code)).size === 3);

  await inv.allocateAsset({ assetId: assets[0].id, roomId: room.id } as never, session);
  const allocated = await db.asset.findUniqueOrThrow({ where: { id: assets[0].id } });
  check("allocating marks the asset allocated", allocated.status === "ALLOCATED", allocated.status);

  let doubleAllocated = false;
  try {
    await inv.allocateAsset({ assetId: assets[0].id, roomId: room.id } as never, session);
    doubleAllocated = true;
  } catch (error) {
    check("an asset cannot be in two places at once", true, (error as Error).message.slice(0, 70));
  }
  if (doubleAllocated) check("an asset cannot be in two places at once", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nDAMAGE NEVER DELETES");
  const report = await inv.reportDamage(
    {
      assetId: assets[0].id,
      residentId: resident.id,
      severity: "MODERATE",
      description: "Ops Probe: back rest cracked.",
      estimatedCost: "800.00",
      imageFileIds: [],
    } as never,
    session
  );
  check("a damage report is numbered", /^NKD-DMG-/.test(report.code), report.code);

  const damagedAsset = await db.asset.findUniqueOrThrow({ where: { id: assets[0].id } });
  check("the asset is NOT deleted", Boolean(damagedAsset));
  check("it moves to DAMAGED", damagedAsset.status === "DAMAGED", damagedAsset.status);
  check("its purchase details survive", eq(damagedAsset.unitCost, "3500.00"));

  let doubleReported = false;
  try {
    await inv.reportDamage(
      { assetId: assets[0].id, severity: "MINOR", description: "Ops Probe second report", imageFileIds: [] } as never,
      session
    );
    doubleReported = true;
  } catch (error) {
    check("an asset cannot have two open damage reports", true, (error as Error).message.slice(0, 70));
  }
  if (doubleReported) check("an asset cannot have two open damage reports", false, "IT WAS ALLOWED");

  await inv.resolveDamage(
    {
      damageReportId: report.id,
      resolution: "REPAIR",
      resolutionNotes: "Ops Probe: carpenter to re-glue and clamp.",
      scheduledFor: dayOnly(daysAhead(2)),
      cost: "600.00",
      chargedAmount: "600.00",
    } as never,
    session
  );
  const repaired = await db.asset.findUniqueOrThrow({ where: { id: assets[0].id } });
  check("choosing repair puts the asset under maintenance", repaired.status === "UNDER_MAINTENANCE", repaired.status);
  const repair = await db.repairRecord.findFirst({ where: { damageReportId: report.id } });
  check("a repair record is scheduled", Boolean(repair) && repair!.status === "SCHEDULED");
  const resolved = await db.damageReport.findUniqueOrThrow({ where: { id: report.id } });
  check("the charge to the resident is recorded", eq(resolved.chargedAmount, "600.00"));

  let reResolved = false;
  try {
    await inv.resolveDamage(
      { damageReportId: report.id, resolution: "WRITE_OFF", resolutionNotes: "Ops Probe again" } as never,
      session
    );
    reResolved = true;
  } catch (error) {
    check("a resolved damage report cannot be resolved again", true, (error as Error).message.slice(0, 70));
  }
  if (reResolved) check("a resolved damage report cannot be resolved again", false, "IT WAS ALLOWED");

  console.log("\nWRITE-OFF RETIRES WITHOUT DELETING");
  const writeOffReport = await inv.reportDamage(
    { assetId: assets[1].id, severity: "TOTAL_LOSS", description: "Ops Probe: frame snapped.", imageFileIds: [] } as never,
    session
  );
  await inv.resolveDamage(
    { damageReportId: writeOffReport.id, resolution: "WRITE_OFF", resolutionNotes: "Ops Probe: beyond repair." } as never,
    session
  );
  const writtenOff = await db.asset.findUniqueOrThrow({ where: { id: assets[1].id } });
  check("a written-off asset still exists", Boolean(writtenOff));
  check("with a reason on the record", writtenOff.status === "WRITTEN_OFF" && Boolean(writtenOff.writtenOffReason));

  // ======================================================================
  console.log("\nRECEIVING A PURCHASE ORDER MOVES INVENTORY");
  const vendor = await db.vendor.create({
    data: { organizationId: admin.organizationId, name: "Ops Probe Traders", code: "OPSPROBE3" },
  });
  const order = await inv.createPurchaseOrder(
    {
      vendorId: vendor.id,
      orderDate: dayOnly(daysAgo(2)),
      taxRate: "13.00",
      items: [
        { stockItemId: item.id, description: "Ops Probe rice restock", quantity: "25", unit: "kg", unitCost: "100.00" },
        { assetCategoryId: category.id, description: "Ops Probe Study Chair", quantity: "2", unit: "pcs", unitCost: "3600.00" },
      ],
    } as never,
    session
  );
  check("the order totals its lines", eq(order.subtotal, "9700.00"), String(order.subtotal));
  check("VAT is applied at 13%", eq(order.taxTotal, "1261.00"), String(order.taxTotal));
  check("grand total includes tax", eq(order.grandTotal, "10961.00"), String(order.grandTotal));

  const stockBefore = await db.stockItem.findUniqueOrThrow({ where: { id: item.id } });
  const assetsBefore = await db.asset.count({ where: { assetCategoryId: category.id } });

  const receipt = await inv.receivePurchaseOrder(
    { purchaseOrderId: order.id, deliveredAt: dayOnly(new Date()), received: [] } as never,
    session
  );
  check("receiving reports what it moved", receipt.stockMovements === 1 && receipt.assetsCreated === 2,
    `${receipt.stockMovements} stock, ${receipt.assetsCreated} assets`);

  const stockAfter = await db.stockItem.findUniqueOrThrow({ where: { id: item.id } });
  check(
    "stock actually increases on receipt",
    eq(stockAfter.quantityOnHand, String(Number(stockBefore.quantityOnHand) + 25)),
    `${stockBefore.quantityOnHand} -> ${stockAfter.quantityOnHand}`
  );
  check("the last unit cost is updated", eq(stockAfter.lastUnitCost, "100.00"));

  const assetsAfter = await db.asset.count({ where: { assetCategoryId: category.id } });
  check("asset lines create individually tracked records", assetsAfter === assetsBefore + 2, `${assetsBefore} -> ${assetsAfter}`);

  const receivedOrder = await db.purchaseOrder.findUniqueOrThrow({ where: { id: order.id } });
  check("the order is marked received", receivedOrder.status === "RECEIVED", receivedOrder.status);

  let overReceived = false;
  try {
    await inv.receivePurchaseOrder(
      { purchaseOrderId: order.id, deliveredAt: dayOnly(new Date()), received: [] } as never,
      session
    );
    overReceived = true;
  } catch (error) {
    check("a fully received order cannot be received again", true, (error as Error).message.slice(0, 70));
  }
  if (overReceived) check("a fully received order cannot be received again", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nCOMPLAINT LIFECYCLE");
  const complaint = await ops.createComplaint(
    {
      hostelId: hostel.id,
      residentId: resident.id,
      roomId: room.id,
      category: "PLUMBING",
      priority: "HIGH",
      title: "Ops Probe: tap leaking",
      description: "Ops Probe: the washbasin tap drips constantly.",
      attachmentFileIds: [],
    } as never,
    session
  );
  check("a complaint is numbered and opens", /^NKD-CMP-/.test(complaint.code) && complaint.status === "OPEN");

  let skipped = false;
  try {
    await ops.transitionComplaint({ complaintId: complaint.id, status: "CLOSED" } as never, session);
    skipped = true;
  } catch (error) {
    check("a complaint cannot jump straight from open to closed", true, (error as Error).message.slice(0, 80));
  }
  if (skipped) check("a complaint cannot jump straight from open to closed", false, "IT WAS ALLOWED");

  await ops.transitionComplaint({ complaintId: complaint.id, status: "ASSIGNED" } as never, session);
  await ops.transitionComplaint({ complaintId: complaint.id, status: "IN_PROGRESS" } as never, session);

  let resolvedWithout = false;
  try {
    await ops.transitionComplaint({ complaintId: complaint.id, status: "RESOLVED" } as never, session);
    resolvedWithout = true;
  } catch (error) {
    check("resolving requires saying how", true, (error as Error).message.slice(0, 70));
  }
  if (resolvedWithout) check("resolving requires saying how", false, "IT WAS ALLOWED");

  await ops.transitionComplaint(
    { complaintId: complaint.id, status: "RESOLVED", resolution: "Ops Probe: washer replaced.", cost: "250.00" } as never,
    session
  );
  const closed = await ops.transitionComplaint({ complaintId: complaint.id, status: "CLOSED" } as never, session);
  check("the full lifecycle completes", closed.status === "CLOSED", closed.status);
  check("the resolution and cost are kept", Boolean(closed.resolution) && eq(closed.cost, "250.00"));

  // ======================================================================
  console.log("\nMAINTENANCE FROM A COMPLAINT");
  const maintenance = await ops.createMaintenance(
    {
      roomId: room.id,
      complaintId: complaint.id,
      origin: "COMPLAINT",
      priority: "MEDIUM",
      title: "Ops Probe: replace tap unit",
      description: "Ops Probe: fit a new mixer tap.",
      scheduledFor: dayOnly(daysAhead(1)),
      estimatedCost: "2500.00",
    } as never,
    session
  );
  check("maintenance raised with a date starts scheduled", maintenance.status === "SCHEDULED", maintenance.status);
  check("it records where it came from", maintenance.origin === "COMPLAINT");

  await ops.transitionMaintenance({ maintenanceRequestId: maintenance.id, status: "IN_PROGRESS" } as never, session);
  const done = await ops.transitionMaintenance(
    { maintenanceRequestId: maintenance.id, status: "COMPLETED", resolution: "Ops Probe: new tap fitted.", actualCost: "2350.00" } as never,
    session
  );
  check("completing records the actual cost", eq(done.actualCost, "2350.00"), String(done.actualCost));

  // ======================================================================
  console.log("\nHOUSEKEEPING");
  const activeRooms = await db.room.count({ where: { hostelId: hostel.id, status: "ACTIVE", archivedAt: null } });

  /* Asserted as created + skipped === active rooms, rather than "created > 0".
     A previous run may already have generated this date, and the guarantee that
     actually matters is COVERAGE: every active room ends up with exactly one
     task, whether this call made it or found it. */
  const generated = await ops.generateDailyTasks(
    { hostelId: hostel.id, scheduledFor: dayOnly(daysAhead(3)), type: "DAILY_CLEAN" } as never,
    session
  );
  check(
    "every active room ends up covered by the daily round",
    generated.created + generated.skipped === activeRooms,
    `created=${generated.created} skipped=${generated.skipped} rooms=${activeRooms}`
  );

  const again = await ops.generateDailyTasks(
    { hostelId: hostel.id, scheduledFor: dayOnly(daysAhead(3)), type: "DAILY_CLEAN" } as never,
    session
  );
  check("running it again creates no duplicates", again.created === 0 && again.skipped === activeRooms,
    `created=${again.created} skipped=${again.skipped}`);

  const tasksOnDate = await db.housekeepingTask.count({
    where: { hostelId: hostel.id, type: "DAILY_CLEAN", scheduledFor: dayOnly(daysAhead(3)) },
  });
  check("exactly one task per room exists for that day", tasksOnDate === activeRooms, `${tasksOnDate} vs ${activeRooms}`);

  const bed = room.beds[0];
  const task = await ops.createHousekeepingTask(
    {
      hostelId: hostel.id,
      roomId: room.id,
      bedId: bed.id,
      type: "CHECKOUT_CLEAN",
      priority: "HIGH",
      scheduledFor: dayOnly(new Date()),
      notes: "Ops Probe turnover",
    } as never,
    session
  );
  await db.bed.update({ where: { id: bed.id }, data: { status: "DIRTY" } });

  await ops.transitionHousekeeping({ taskId: task.id, status: "IN_PROGRESS" } as never, session);
  await ops.transitionHousekeeping(
    { taskId: task.id, status: "COMPLETED", bedStatusAfter: "AVAILABLE" } as never,
    session
  );
  const cleanedBed = await db.bed.findUniqueOrThrow({ where: { id: bed.id } });
  check("completing a clean can return the bed to the map", cleanedBed.status === "AVAILABLE", cleanedBed.status);

  const verified = await ops.transitionHousekeeping({ taskId: task.id, status: "VERIFIED" } as never, session);
  check("a completed task can be verified", verified.status === "VERIFIED", verified.status);

  let badJump = false;
  try {
    await ops.transitionHousekeeping({ taskId: task.id, status: "IN_PROGRESS" } as never, session);
    badJump = true;
  } catch (error) {
    check("a verified task cannot be reopened", true, (error as Error).message.slice(0, 70));
  }
  if (badJump) check("a verified task cannot be reopened", false, "IT WAS ALLOWED");

  // ======================================================================
  console.log("\nLAUNDRY");
  const price = await db.laundryItemPrice.findFirstOrThrow({ where: { code: "SHIRT" } });
  const laundry = await ops.createLaundryOrder(
    {
      residentId: resident.id,
      items: [
        { itemPriceId: price.id, description: "Shirt", quantity: 4, unitPrice: String(price.unitPrice) },
        { description: "Trousers", quantity: 2, unitPrice: "45.00" },
      ],
    } as never,
    session
  );
  check("a laundry order totals its items", eq(laundry.totalAmount, "230.00"), String(laundry.totalAmount));
  check("it is numbered and starts as received", /^NKD-LND-/.test(laundry.code) && laundry.status === "RECEIVED");

  let laundrySkip = false;
  try {
    await ops.transitionLaundry({ laundryOrderId: laundry.id, status: "DELIVERED" } as never, session);
    laundrySkip = true;
  } catch (error) {
    check("laundry cannot skip from received to delivered", true, (error as Error).message.slice(0, 80));
  }
  if (laundrySkip) check("laundry cannot skip from received to delivered", false, "IT WAS ALLOWED");

  for (const status of ["WASHING", "DRYING", "IRONING", "READY", "DELIVERED"]) {
    await ops.transitionLaundry({ laundryOrderId: laundry.id, status } as never, session);
  }
  const delivered = await db.laundryOrder.findUniqueOrThrow({ where: { id: laundry.id } });
  check("the full laundry lifecycle completes", delivered.status === "DELIVERED" && Boolean(delivered.deliveredAt));

  console.log("\nLAUNDRY REACHES BILLING");
  const billed = await ops.invoiceLaundry({ residentId: resident.id, dueDate: dayOnly(daysAhead(7)) } as never, session);
  check("delivered laundry is billed onto an invoice", eq(billed.total, "230.00"), billed.total);

  const invoice = await db.invoice.findUniqueOrThrow({ where: { id: billed.invoiceId }, include: { items: true } });
  check("the invoice line is a LAUNDRY charge", invoice.items[0].chargeType === "LAUNDRY");
  check("and links back to the order", Boolean(invoice.items[0].laundryOrderId));

  let doubleBilled = false;
  try {
    await ops.invoiceLaundry({ residentId: resident.id, dueDate: dayOnly(daysAhead(7)) } as never, session);
    doubleBilled = true;
  } catch (error) {
    check("the same laundry cannot be billed twice", true, (error as Error).message.slice(0, 70));
  }
  if (doubleBilled) check("the same laundry cannot be billed twice", false, "IT WAS ALLOWED");

  await clearProbes();

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nVerification crashed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
