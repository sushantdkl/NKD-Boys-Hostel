import "./guard.mjs";
import { db } from "../../src/server/db/index.js";

/* ==========================================================================
   INVARIANT VERIFICATION

   Proves that the database itself refuses to break the domain rules, rather
   than trusting the application to remember them. Every check must FAIL to
   write; a check that succeeds is a bug in the schema.

   Run with: npm run test:db
   ========================================================================== */


let passed = 0;
let failed = 0;

async function mustReject(label: string, action: () => Promise<unknown>) {
  try {
    await action();
    console.log(`  FAIL  ${label}`);
    console.log("        ^ the database ALLOWED this. It must not.");
    failed += 1;
  } catch (error) {
    const message = (error as Error).message.split("\n").find((l) => l.trim())?.trim() ?? "rejected";
    console.log(`  ok    ${label}`);
    console.log(`        rejected: ${message.slice(0, 110)}`);
    passed += 1;
  }
}

async function mustAllow(label: string, action: () => Promise<unknown>) {
  try {
    await action();
    console.log(`  ok    ${label}`);
    passed += 1;
  } catch (error) {
    console.log(`  FAIL  ${label}`);
    console.log(`        unexpectedly rejected: ${(error as Error).message.slice(0, 160)}`);
    failed += 1;
  }
}

async function main() {
  console.log("Verifying domain invariants against a temporary database.\n");


  const org = await db.organization.findFirstOrThrow();
  const hostel = await db.hostel.findFirstOrThrow();
  const room = await db.room.findFirstOrThrow({ where: { status: "ACTIVE" }, include: { beds: true } });
  const bed = room.beds[0];

  // Two throwaway residents to contend over the same bed.
  const [alpha, bravo] = await Promise.all([
    db.resident.create({
      data: { code: "VERIFY-A", fullName: "Verify Alpha", phone: "+9779800000001" },
    }),
    db.resident.create({
      data: { code: "VERIFY-B", fullName: "Verify Bravo", phone: "+9779800000002" },
    }),
  ]);

  const stayA = await db.stay.create({
    data: {
      code: "VERIFY-STY-A", residentId: alpha.id, hostelId: hostel.id, status: "ACTIVE",
      admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
    },
  });
  const stayB = await db.stay.create({
    data: {
      code: "VERIFY-STY-B", residentId: bravo.id, hostelId: hostel.id, status: "ACTIVE",
      admissionDate: new Date("2026-08-01"), monthlyRent: "12000.00",
    },
  });

  console.log("OCCUPANCY");
  await mustAllow("a free bed accepts its first active assignment", () =>
    db.bedAssignment.create({
      data: { stayId: stayA.id, bedId: bed.id, assignedFrom: new Date("2026-08-01"), monthlyRent: "12000.00" },
    })
  );

  await mustReject("a second occupant cannot be assigned the same bed", () =>
    db.bedAssignment.create({
      data: { stayId: stayB.id, bedId: bed.id, assignedFrom: new Date("2026-08-02"), monthlyRent: "12000.00" },
    })
  );

  await mustReject("the same resident cannot hold two open stays", () =>
    db.stay.create({
      data: {
        code: "VERIFY-STY-A2", residentId: alpha.id, hostelId: hostel.id, status: "ACTIVE",
        admissionDate: new Date("2026-09-01"), monthlyRent: "12000.00",
      },
    })
  );

  await mustAllow("releasing the bed frees it for the next occupant", async () => {
    await db.bedAssignment.updateMany({
      where: { bedId: bed.id, status: "ACTIVE" },
      data: { status: "RELEASED", releasedAt: new Date("2026-08-03") },
    });
    await db.bedAssignment.create({
      data: { stayId: stayB.id, bedId: bed.id, assignedFrom: new Date("2026-08-03"), monthlyRent: "12000.00" },
    });
  });

  console.log("\nCONCURRENCY");
  const freeBed = room.beds[1] ?? bed;
  await db.bedAssignment.updateMany({
    where: { stayId: stayB.id, status: "ACTIVE" },
    data: { status: "RELEASED", releasedAt: new Date("2026-08-05") },
  });
  const contenders = [stayA.id, stayB.id].map((stayId) =>
    db.bedAssignment.create({
      data: { stayId, bedId: freeBed.id, assignedFrom: new Date("2026-08-05"), monthlyRent: "12000.00" },
    })
  );
  const outcomes = await Promise.allSettled(contenders);
  const wins = outcomes.filter((o) => o.status === "fulfilled").length;
  if (wins === 1) {
    console.log("  ok    two simultaneous assignments to one bed: exactly 1 won, 1 was rejected");
    passed += 1;
  } else {
    console.log(`  FAIL  two simultaneous assignments to one bed: ${wins} succeeded, expected exactly 1`);
    failed += 1;
  }

  console.log("\nHISTORY IS APPEND-ONLY");
  const auditRow = await db.auditLog.create({
    data: { organizationId: org.id, action: "CREATE", summary: "verification probe" },
  });
  await mustReject("audit entries cannot be edited", () =>
    db.auditLog.update({ where: { id: auditRow.id }, data: { summary: "tampered" } })
  );
  await mustReject("audit entries cannot be deleted", () =>
    db.auditLog.delete({ where: { id: auditRow.id } })
  );

  const attendanceRow = await db.attendanceEvent.create({
    data: { residentId: alpha.id, type: "IN", occurredAt: new Date() },
  });
  await mustReject("attendance events cannot be rewritten", () =>
    db.attendanceEvent.update({ where: { id: attendanceRow.id }, data: { type: "OUT" } })
  );
  await mustAllow("a mistake is corrected by appending MANUAL_CORRECTION", () =>
    db.attendanceEvent.create({
      data: {
        residentId: alpha.id, type: "MANUAL_CORRECTION", occurredAt: new Date(),
        correctsId: attendanceRow.id, remarks: "Recorded against the wrong resident.",
      },
    })
  );

  console.log("\nMONEY");
  const invoice = await db.invoice.create({
    data: {
      number: "VERIFY-INV-1", residentId: alpha.id, status: "DRAFT",
      issueDate: new Date("2026-08-01"), dueDate: new Date("2026-08-10"),
      subtotal: "12000.00", grandTotal: "12000.00", amountPaid: "0.00", balance: "12000.00",
    },
  });

  await mustReject("an invoice balance that does not reconcile is refused", () =>
    db.invoice.update({ where: { id: invoice.id }, data: { amountPaid: "5000.00" } })
  );

  await mustAllow("paying an invoice reconciles when both fields move together", () =>
    db.invoice.update({
      where: { id: invoice.id },
      data: { amountPaid: "5000.00", balance: "7000.00", status: "PARTIALLY_PAID" },
    })
  );

  await mustReject("a payment cannot be recorded for a negative amount", () =>
    db.payment.create({
      data: {
        receiptNumber: "VERIFY-RCP-NEG", residentId: alpha.id, amount: "-500.00",
        paidAt: new Date(), mode: "CASH",
      },
    })
  );

  await mustReject("more of a payment cannot be unallocated than was received", () =>
    db.payment.create({
      data: {
        receiptNumber: "VERIFY-RCP-OVER", residentId: alpha.id, amount: "1000.00",
        unallocatedAmount: "1500.00", paidAt: new Date(), mode: "CASH",
      },
    })
  );

  await mustReject("stock cannot be driven negative", () =>
    db.stockItem.updateMany({ where: { code: "RICE" }, data: { quantityOnHand: "-5.000" } })
  );

  console.log("\nPROPERTY");
  await mustReject("a room cannot have zero capacity", () =>
    db.room.update({ where: { id: room.id }, data: { capacity: 0 } })
  );

  await mustReject("a stay cannot end before it begins", () =>
    db.stay.update({
      where: { id: stayA.id },
      data: { plannedEndDate: new Date("2026-07-01") },
    })
  );

  await mustReject("a room holding historical stays cannot be deleted", () =>
    db.room.delete({ where: { id: room.id } })
  );

  await mustReject("a resident with history cannot be deleted", () =>
    db.resident.delete({ where: { id: alpha.id } })
  );

  console.log(`\n${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error("\nVerification crashed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await db.close();
  });
