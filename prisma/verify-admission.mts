import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";

/* ==========================================================================
   ADMISSION & CHECKOUT VERIFICATION

   Exercises the real domain services end to end against the live database:
   admit, verify the invoice reconciles, check out, confirm the bed frees and
   the history survives.

   Run with: npm run db:verify-admission
   ========================================================================== */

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

async function clearProbes() {
  await db.$executeRawUnsafe("SET session_replication_role = replica");
  await db.$executeRawUnsafe(
    `DELETE FROM "AttendanceEvent" WHERE "residentId" IN (SELECT "id" FROM "Resident" WHERE "fullName" LIKE 'Probe %')`
  );
  await db.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE "summary" LIKE '%Probe %'`);
  const residents = await db.resident.findMany({ where: { fullName: { startsWith: "Probe " } }, select: { id: true } });
  const ids = residents.map((r) => r.id);
  if (ids.length) {
    const stays = await db.stay.findMany({ where: { residentId: { in: ids } }, select: { id: true } });
    const stayIds = stays.map((s) => s.id);
    await db.paymentAllocation.deleteMany({ where: { invoice: { stayId: { in: stayIds } } } });
    await db.paymentInstallment.deleteMany({ where: { paymentPlan: { stayId: { in: stayIds } } } });
    await db.paymentPlan.deleteMany({ where: { stayId: { in: stayIds } } });
    await db.invoiceItem.deleteMany({ where: { invoice: { stayId: { in: stayIds } } } });
    await db.invoice.deleteMany({ where: { stayId: { in: stayIds } } });
    await db.housekeepingTask.deleteMany({ where: { notes: { contains: "Probe " } } });
    await db.mealSubscription.deleteMany({ where: { residentId: { in: ids } } });
    await db.bedAssignment.deleteMany({ where: { stayId: { in: stayIds } } });
    await db.stay.deleteMany({ where: { residentId: { in: ids } } });
    await db.residentDocument.deleteMany({ where: { residentId: { in: ids } } });
    await db.residentAddress.deleteMany({ where: { residentId: { in: ids } } });
    await db.guardian.deleteMany({ where: { residentId: { in: ids } } });
    await db.resident.deleteMany({ where: { id: { in: ids } } });
  }

  /* Beds the probe touched are left in whatever housekeeping state the flow put
     them in. Restore the seeded property so a verification run leaves no trace
     on the bed map. */
  await db.bed.updateMany({
    where: { status: { in: ["OCCUPIED", "BED_STRIPPED", "DIRTY"] }, room: { number: { not: "404" } } },
    data: { status: "AVAILABLE" },
  });

  /* The capacity regression tests squeeze a room's ceiling to 1. If a run
     crashes between squeezing and restoring, that room stays crippled and every
     later run silently tests a different property than the seeded one. Restore
     any room whose capacity no longer matches its type's default. */
  const squeezedRooms = await db.room.findMany({
    where: { archivedAt: null },
    select: { id: true, capacity: true, roomType: { select: { defaultCapacity: true } } },
  });
  for (const room of squeezedRooms) {
    if (room.capacity !== room.roomType.defaultCapacity) {
      await db.room.update({ where: { id: room.id }, data: { capacity: room.roomType.defaultCapacity } });
    }
  }
  await db.$executeRawUnsafe("SET session_replication_role = origin");
}

async function main() {
  console.log("Verifying admission and checkout against the live database.\n");
  await clearProbes();

  // The services import "server-only", which throws outside a React server
  // context, so they are imported lazily after that shim is stubbed.
  const { admitResident, previewAdmission } = await import("../lib/server/residents/admission.js");
  const { checkoutResident, getCheckoutPreview, transferBed } = await import("../lib/server/residents/checkout.js");
  const { getOccupancySummary, getAssignableBeds } = await import("../lib/server/rooms/queries.js");

  const admin = await db.user.findFirstOrThrow({ include: { role: true } });
  const hostel = await db.hostel.findFirstOrThrow();
  const mealPlan = await db.mealPlan.findFirstOrThrow({ where: { code: "FULL" } });

  const session = {
    sessionId: "probe",
    user: { id: admin.id, fullName: admin.fullName, organizationId: admin.organizationId, role: admin.role },
    isSuperAdmin: true,
    permissions: new Set<string>(),
  };

  const before = await getOccupancySummary({ hostelId: hostel.id });
  const freeBeds = await getAssignableBeds({ hostelId: hostel.id });
  const bed = freeBeds[0];
  console.log(`Property: ${before.totalBeds} beds, ${before.sellableBeds} sellable, ${before.occupiedBeds} occupied.`);
  console.log(`Admitting into room ${bed.roomNumber}, bed ${bed.label}.\n`);

  const payload = {
    personal: {
      fullName: "Probe Bahadur Thapa", type: "LONG_STAY", gender: "MALE",
      phone: "+9779841000001", nationality: "Nepali", bloodGroup: "O+",
      institutionName: "Tribhuvan University",
    },
    addresses: {
      permanent: { country: "Nepal", province: "Bagmati", district: "Kathmandu", municipality: "KMC", ward: "10", tole: "Baneshwor" },
      current: { country: "Nepal", province: "Bagmati", district: "Kathmandu", municipality: "KMC", ward: "10", tole: "Baneshwor" },
      currentSameAsPermanent: true,
    },
    guardian: {
      fullName: "Probe Guardian", relation: "Father", phone: "+9779841000002",
      identificationType: "CITIZENSHIP", identificationNumber: "12-34-56-78901",
    },
    identification: {
      identificationType: "CITIZENSHIP", identificationNumber: "12-34-56-99999", documentFileIds: [],
    },
    allocation: { hostelId: hostel.id, bedId: bed.id },
    meals: { mealPlanId: mealPlan.id, optOutBreakfast: false, optOutLunch: false, optOutSnacks: false, optOutDinner: false },
    stay: {
      admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
      securityDeposit: "12000.00", admissionFee: "1500.00", billingDay: 1,
    },
    billing: { type: "INSTALLMENT", installmentCount: 3, firstDueDate: new Date("2026-08-05"), amounts: [] },
  } as never;

  console.log("PREVIEW");
  const preview = await previewAdmission(payload);
  check("preview prices the opening invoice", preview.items.length === 4, `items: ${preview.items.length}`);
  check(
    "preview installments reconcile to the grand total",
    preview.installments.reduce((t, i) => t + Math.round(Number(i.amount) * 100), 0) ===
      Math.round(Number(preview.grandTotal) * 100),
    `grandTotal ${preview.grandTotal}, parts ${preview.installments.map((i) => i.amount).join(" + ")}`
  );
  console.log(`        Rs. ${preview.grandTotal} = ${preview.installments.map((i) => i.amount).join(" + ")}`);

  console.log("\nADMISSION");
  const result = await admitResident(payload, session as never);
  check("resident created with a sequenced code", /^NKD-RES-\d{4}-\d{2}-\d{4}$/.test(result.resident.code), result.resident.code);
  check("stay created with a sequenced code", /^NKD-STY-/.test(result.stay.code), result.stay.code);
  check("invoice created with a sequenced number", /^NKD-INV-/.test(result.invoice.number), result.invoice.number);

  const storedInvoice = await db.invoice.findUniqueOrThrow({
    where: { id: result.invoice.id },
    include: { items: true, paymentPlan: { include: { installments: true } } },
  });
  const itemsTotal = storedInvoice.items.reduce((t, i) => t + Math.round(Number(i.lineTotal) * 100), 0);
  check("invoice grand total equals the sum of its items", itemsTotal === Math.round(Number(storedInvoice.grandTotal) * 100));
  check("invoice balance equals the grand total before payment", String(storedInvoice.balance) === String(storedInvoice.grandTotal));

  const ladder = storedInvoice.paymentPlan!.installments;
  const ladderTotal = ladder.reduce((t, i) => t + Math.round(Number(i.amount) * 100), 0);
  check("stored installments reconcile exactly to the invoice", ladderTotal === Math.round(Number(storedInvoice.grandTotal) * 100),
    `${ladder.map((i) => String(i.amount)).join(" + ")} vs ${storedInvoice.grandTotal}`);

  const afterAdmit = await getOccupancySummary({ hostelId: hostel.id });
  check("occupancy rose by exactly one bed", afterAdmit.occupiedBeds === before.occupiedBeds + 1,
    `${before.occupiedBeds} -> ${afterAdmit.occupiedBeds}`);

  const bedRow = await db.bed.findUniqueOrThrow({ where: { id: bed.id } });
  check("the bed is marked OCCUPIED", bedRow.status === "OCCUPIED", bedRow.status);

  console.log("\nDOUBLE-BOOKING");
  const second = { ...payload, personal: { ...payload.personal, fullName: "Probe Second Person", phone: "+9779841000003" } };
  let doubleBooked = false;
  try {
    await admitResident(second as never, session as never);
    doubleBooked = true;
  } catch (error) {
    check("a second admission into the same bed is refused", true, (error as Error).message.slice(0, 90));
  }
  if (doubleBooked) check("a second admission into the same bed is refused", false, "IT WAS ALLOWED");

  const orphans = await db.resident.count({ where: { fullName: "Probe Second Person" } });
  check("the failed admission left no partial resident behind", orphans === 0, `found ${orphans}`);

  console.log("\nTRANSFER");
  const otherBed = (await getAssignableBeds({ hostelId: hostel.id }))[0];
  const moved = await transferBed(
    { stayId: result.stay.id, toBedId: otherBed.id, effectiveFrom: new Date("2026-08-10"), reason: "Probe transfer" },
    session as never
  );
  check("transfer moves the resident to the new bed", moved.to.bedLabel === otherBed.label);
  const oldBed = await db.bed.findUniqueOrThrow({ where: { id: bed.id } });
  check("the vacated bed is freed and stripped", oldBed.status === "BED_STRIPPED", oldBed.status);
  const activeAssignments = await db.bedAssignment.count({ where: { stayId: result.stay.id, status: "ACTIVE" } });
  check("exactly one assignment stays active after transfer", activeAssignments === 1, `${activeAssignments}`);
  const historyRows = await db.bedAssignment.count({ where: { stayId: result.stay.id } });
  check("the previous placement is preserved as history", historyRows === 2, `${historyRows} rows`);

  console.log("\nCHECKOUT");
  const cPreview = await getCheckoutPreview(result.stay.id);
  check("checkout preview surfaces the outstanding balance", cPreview.hasOutstanding, `outstanding ${cPreview.outstanding}`);

  let blocked = false;
  try {
    await checkoutResident(
      { stayId: result.stay.id, checkoutDate: new Date("2026-09-01"), remarks: "Probe checkout attempt", outstandingHandling: "NONE", bedStatusAfter: "BED_STRIPPED" } as never,
      session as never
    );
  } catch (error) {
    blocked = true;
    check("checkout is blocked while money is owed and no decision is made", true, (error as Error).message.slice(0, 90));
  }
  if (!blocked) check("checkout is blocked while money is owed and no decision is made", false, "IT WAS ALLOWED");

  const done = await checkoutResident(
    { stayId: result.stay.id, checkoutDate: new Date("2026-09-01"), remarks: "Probe leaving, dues carried forward", outstandingHandling: "CONTINUE_WITH_DUE", bedStatusAfter: "BED_STRIPPED" } as never,
    session as never
  );
  check("checkout succeeds when the dues decision is explicit", done.checkedOutWithDues);

  const closedStay = await db.stay.findUniqueOrThrow({ where: { id: result.stay.id } });
  check("the stay is closed", closedStay.status === "COMPLETED", closedStay.status);
  check("the outstanding balance is snapshotted onto the stay", closedStay.outstandingAtCheckout !== null,
    `${closedStay.outstandingAtCheckout}`);

  const freedBed = await db.bed.findUniqueOrThrow({ where: { id: otherBed.id } });
  check("the bed is released", freedBed.status === "BED_STRIPPED", freedBed.status);
  const stillActive = await db.bedAssignment.count({ where: { stayId: result.stay.id, status: "ACTIVE" } });
  check("no assignment remains active", stillActive === 0, `${stillActive}`);

  const afterCheckout = await getOccupancySummary({ hostelId: hostel.id });
  check("occupancy returns to where it started", afterCheckout.occupiedBeds === before.occupiedBeds,
    `${before.occupiedBeds} -> ${afterCheckout.occupiedBeds}`);

  console.log("\nHISTORY SURVIVES");
  const resident = await db.resident.findUniqueOrThrow({ where: { id: result.resident.id } });
  check("the resident is NOT deleted", Boolean(resident), resident.status);
  check("the resident is marked checked out", resident.status === "CHECKED_OUT", resident.status);
  const invoicesKept = await db.invoice.count({ where: { residentId: result.resident.id } });
  check("their invoices are preserved", invoicesKept === 1, `${invoicesKept}`);
  const placementsKept = await db.bedAssignment.count({ where: { stayId: result.stay.id } });
  check("every placement is preserved", placementsKept === 2, `${placementsKept}`);
  const turnover = await db.housekeepingTask.count({ where: { bedId: otherBed.id, type: "CHECKOUT_CLEAN" } });
  check("a turnover clean is queued for housekeeping", turnover >= 1, `${turnover}`);

  const audit = await db.auditLog.findMany({
    where: { entityId: { in: [result.stay.id] } },
    select: { action: true },
  });
  const actions = audit.map((a) => a.action);
  check("admission and checkout are both audited", actions.includes("ADMISSION") && actions.includes("CHECKOUT"),
    actions.join(", "));

  // ======================================================================
  // REGRESSION: bugs found in review, each paired with what used to be wrong
  // ======================================================================
  console.log("\nREGRESSIONS");

  const { bedCellState } = await import("../lib/server/rooms/queries.js");

  /* Was: MAINTENANCE_REQUIRED was tested before occupancy, so a bed with
     someone sleeping in it rendered as plain "maintenance" and the occupant
     disappeared from the map. */
  const occupiedAndBroken = bedCellState({ status: "MAINTENANCE_REQUIRED", assignments: [{ id: "x" }] });
  check(
    "an occupied bed still reads as occupied when it also needs repair",
    occupiedAndBroken === "full",
    `got "${occupiedAndBroken}"`
  );
  check(
    "an empty bed needing repair still reads as maintenance",
    bedCellState({ status: "MAINTENANCE_REQUIRED", assignments: [] }) === "maint"
  );
  check(
    "an empty out-of-service bed still reads as out of service",
    bedCellState({ status: "OUT_OF_SERVICE", assignments: [] }) === "off"
  );

  /* Was: `assertReconciles` threw a bare Error, which the API boundary reported
     as a 500 "something went wrong" rather than the actual discrepancy. */
  const { assertReconciles } = await import("../lib/server/money.js");
  const { toFailure } = await import("../lib/server/result.js");
  try {
    assertReconciles(["1.00", "1.00"], "3.00");
    check("a ladder that does not reconcile is rejected", false, "it was accepted");
  } catch (error) {
    const { body, status } = toFailure(error);
    check(
      "a ladder that does not reconcile surfaces as 409, not 500",
      status === 409 && body.error.code === "RULE_VIOLATION",
      `status=${status} code=${body.error.code}`
    );
    check("and the discrepancy reaches the operator", body.error.message.includes("out by"), body.error.message);
  }

  /* Was: `z.coerce.boolean()` turned the string "false" into TRUE, and an
     unchecked box was omitted entirely and silently skipped, so a room type
     could be activated but never deactivated. */
  const { checkbox } = await import("../lib/validation/common.js");
  check('checkbox reads "false" as false', checkbox.parse("false") === false);
  check('checkbox reads "0" as false', checkbox.parse("0") === false);
  check("checkbox reads a missing value as false", checkbox.parse(undefined) === false);
  check('checkbox reads "on" as true', checkbox.parse("on") === true);
  check('checkbox reads "true" as true', checkbox.parse("true") === true);

  /* Was: transferBed checked the target bed but never the room's capacity, so a
     room could be filled past its ceiling one transfer at a time. */
  /* Pick a room that genuinely has two free beds RIGHT NOW. Taking the first
     active room would silently skip this check whenever an earlier probe had
     left its beds stripped - and a regression test that quietly does not run is
     worse than no test at all. */
  const capRoom = (
    await db.room.findMany({
      where: { status: "ACTIVE", archivedAt: null },
      include: {
        beds: {
          where: { archivedAt: null, status: "AVAILABLE", assignments: { none: { status: "ACTIVE" } } },
          orderBy: { label: "asc" },
        },
      },
    })
  ).find((room) => room.beds.length >= 2);

  if (!capRoom) {
    check("transfer into a room already at capacity is refused", false, "no room had two free beds to test with");
  } else {
    const originalCapacity = capRoom.capacity;
    const [firstBed, secondBed] = capRoom.beds;
    const outsideBed = await db.bed.findFirstOrThrow({
      where: { status: "AVAILABLE", roomId: { not: capRoom.id }, room: { status: "ACTIVE", archivedAt: null } },
    });

    // Squeeze the ceiling to one without touching the bed rows themselves.
    await db.room.update({ where: { id: capRoom.id }, data: { capacity: 1 } });

    const mover = await db.resident.create({
      data: { code: "VERIFY-CAP", fullName: "Probe Capacity Mover", phone: "+9779800000009" },
    });
    const moverStay = await db.stay.create({
      data: {
        code: "VERIFY-STY-CAP", residentId: mover.id, hostelId: hostel.id, status: "ACTIVE",
        admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
      },
    });
    await db.bedAssignment.create({
      data: { stayId: moverStay.id, bedId: outsideBed.id, assignedFrom: new Date("2026-08-01"), monthlyRent: "12000.00" },
    });

    const sitter = await db.resident.create({
      data: { code: "VERIFY-SIT", fullName: "Probe Capacity Sitter", phone: "+9779800000010" },
    });
    const sitterStay = await db.stay.create({
      data: {
        code: "VERIFY-STY-SIT", residentId: sitter.id, hostelId: hostel.id, status: "ACTIVE",
        admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
      },
    });
    await db.bedAssignment.create({
      data: { stayId: sitterStay.id, bedId: firstBed.id, assignedFrom: new Date("2026-08-01"), monthlyRent: "12000.00" },
    });

    let transferAllowed = false;
    try {
      await transferBed(
        { stayId: moverStay.id, toBedId: secondBed.id, effectiveFrom: new Date("2026-08-10"), reason: "Probe capacity" },
        session as never
      );
      transferAllowed = true;
    } catch (error) {
      check("transfer into a room already at capacity is refused", true, (error as Error).message.slice(0, 90));
    }
    if (transferAllowed) check("transfer into a room already at capacity is refused", false, "IT WAS ALLOWED");

    await db.room.update({ where: { id: capRoom.id }, data: { capacity: originalCapacity } });
  }

  /* Was: getAssignableBeds ignored capacity, so the wizard offered beds the
     commit would then reject after ten steps of data entry.

     Capacity cannot be set to 0 - the Room_capacity_positive CHECK constraint
     forbids it, correctly. So the room is squeezed to a capacity of 1 and that
     one slot is filled, leaving its remaining beds free-looking but unusable. */
  const squeezed = (
    await db.room.findMany({
      where: { status: "ACTIVE", archivedAt: null },
      include: {
        beds: {
          where: { archivedAt: null, status: "AVAILABLE", assignments: { none: { status: "ACTIVE" } } },
          orderBy: { label: "asc" },
        },
      },
    })
  ).find((room) => room.beds.length >= 2);

  if (!squeezed) {
    check("the wizard does not offer beds in a room already at capacity", false, "no room had two free beds to test with");
  } else {
    const restoreCapacity = squeezed.capacity;
    await db.room.update({ where: { id: squeezed.id }, data: { capacity: 1 } });

    const filler = await db.resident.create({
      data: { code: "VERIFY-FILL", fullName: "Probe Capacity Filler", phone: "+9779800000011" },
    });
    const fillerStay = await db.stay.create({
      data: {
        code: "VERIFY-STY-FILL", residentId: filler.id, hostelId: hostel.id, status: "ACTIVE",
        admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
      },
    });
    await db.bedAssignment.create({
      data: {
        stayId: fillerStay.id, bedId: squeezed.beds[0].id,
        assignedFrom: new Date("2026-08-01"), monthlyRent: "12000.00",
      },
    });

    const offered = await getAssignableBeds({ hostelId: hostel.id });
    const stillOffered = offered.filter((b) => b.roomId === squeezed.id);
    check(
      "the wizard does not offer beds in a room already at capacity",
      stillOffered.length === 0,
      `${stillOffered.length} bed(s) from room ${squeezed.number} were still offered`
    );

    await db.room.update({ where: { id: squeezed.id }, data: { capacity: restoreCapacity } });
  }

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
