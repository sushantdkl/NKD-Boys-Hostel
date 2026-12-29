import "server-only";
import { convertAdmission } from "@/server/inquiries/service";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { conflict, notFound, ruleViolation } from "@/server/result";
import { recordIdentity, reopenProfile, resolveIdentity, saveAddress, savePrimaryGuardian } from "./identity.js";
import { add, assertReconciles, isPositive, splitEvenly, sum, ZERO } from "@/server/money";

/* ==========================================================================
   ADMISSION

   One transaction, or nothing. An admission touches a dozen tables - resident,
   guardian, two addresses, documents, stay, bed assignment, meal subscription,
   invoice, invoice items, payment plan, installments - and a partially admitted
   resident is worse than a failed admission: they hold a bed nobody can see,
   with no invoice and no way to check them out.

   So every write below runs inside `db.transaction`. If the bed is taken
   between the availability check and the write, the partial unique index on
   BedAssignment rejects the insert and the whole thing rolls back.
   ========================================================================== */

/** Guards that must hold before a bed can be assigned. Checked inside the tx. */
async function assertBedIsAssignable(tx, bedId) {
  await tx.sql`SELECT b.id FROM "Bed" b JOIN "Room" r ON r.id = b."roomId"
    WHERE b.id = ${bedId} FOR UPDATE OF r, b`;
  const bed = await tx.bed.findUnique({
    where: { id: bedId },
    include: {
      room: { select: { id: true, number: true, status: true, capacity: true, archivedAt: true, hostelId: true, genderAllowance: true } },
      assignments: { where: { status: "ACTIVE" }, select: { id: true } },
    },
  });

  if (!bed || bed.archivedAt) throw notFound("Bed");
  if (bed.room.archivedAt) throw ruleViolation("That room has been archived.");

  if (bed.room.status !== "ACTIVE") {
    throw ruleViolation(`Room ${bed.room.number} is ${bed.room.status.toLowerCase().replace(/_/g, " ")}.`);
  }
  if (!bed.assignments.length && bed.status !== "AVAILABLE") {
    throw ruleViolation(
      `Bed ${bed.label} in room ${bed.room.number} is ${bed.status.toLowerCase().replace(/_/g, " ")}.`
    );
  }
  if (bed.assignments.length > 0) {
    throw conflict(`Bed ${bed.label} in room ${bed.room.number} is already occupied.`);
  }

  /* Capacity is a room-level ceiling, independent of how many bed rows exist -
     it stops an over-provisioned room being filled beyond what it can hold. */
  const activeInRoom = await tx.bedAssignment.count({
    where: { status: "ACTIVE", bed: { roomId: bed.room.id } },
  });
  if (activeInRoom >= bed.room.capacity) {
    throw ruleViolation(
      `Room ${bed.room.number} is at its capacity of ${bed.room.capacity}. Free a bed before assigning another.`
    );
  }

  return bed;
}

/** Builds the opening invoice lines from the agreed commercials. */
function buildInvoiceItems({ stay, mealPlan, roomNumber, bedLabel }) {
  const items = [];

  if (isPositive(stay.securityDeposit)) {
    items.push({
      chargeType: "DEPOSIT",
      description: "Refundable security deposit",
      quantity: "1.000",
      unitPrice: stay.securityDeposit,
      lineTotal: stay.securityDeposit,
    });
  }

  if (isPositive(stay.admissionFee)) {
    items.push({
      chargeType: "ADMISSION_FEE",
      description: "One-time admission fee",
      quantity: "1.000",
      unitPrice: stay.admissionFee,
      lineTotal: stay.admissionFee,
    });
  }

  items.push({
    chargeType: "RENT",
    description: `First month rent - room ${roomNumber}, bed ${bedLabel}`,
    quantity: "1.000",
    unitPrice: stay.monthlyRent,
    lineTotal: stay.monthlyRent,
  });

  if (mealPlan) {
    items.push({
      chargeType: "MEAL",
      description: `First month meals - ${mealPlan.name}`,
      quantity: "1.000",
      unitPrice: String(mealPlan.monthlyCharge),
      lineTotal: String(mealPlan.monthlyCharge),
    });
  }

  return items;
}

/** Adds `months` to an ISO date, clamping the day to the target month's length. */
function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * Admits a resident: creates every record, allocates the bed and raises the
 * opening invoice, atomically.
 *
 * @param {object} input   an `admissionSchema`-validated payload
 * @param {object} session from getSession(), for attribution and audit
 */
export async function admitResident(input, session) {
  const { personal, addresses, guardian, identification, allocation, meals, stay, billing } = input;
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    // --- 1. the bed must still be free, checked under the transaction -----
    const bed = await assertBedIsAssignable(tx, allocation.bedId);

    const hostel = await tx.hostel.findUnique({ where: { id: allocation.hostelId } });
    if (!hostel?.isActive || hostel.organizationId !== organizationId || hostel.id !== bed.room.hostelId ||
        (session.user.hostelId && hostel.id !== session.user.hostelId)) throw notFound("Hostel");
    const { returning, distinct } = await resolveIdentity(tx, input);
    const gender = returning?.gender ?? personal.gender;
    if ([hostel.genderPolicy, bed.room.genderAllowance].some(rule => rule !== "MIXED" && rule !== gender)) {
      throw ruleViolation("The resident does not meet this room’s eligibility criteria.");
    }

    const mealPlan = meals.mealPlanId
      ? await tx.mealPlan.findUnique({ where: { id: meals.mealPlanId } })
      : null;
    if (meals.mealPlanId && !mealPlan) throw notFound("Meal plan");

    // --- 2. identifiers ---------------------------------------------------
    const [residentCode, stayCode, invoiceNumber] = [
      returning?.code ?? await nextNumber(tx, { organizationId, key: SequenceKey.RESIDENT }),
      await nextNumber(tx, { organizationId, key: SequenceKey.STAY }),
      await nextNumber(tx, { organizationId, key: SequenceKey.INVOICE }),
    ];

    // --- 3. the resident --------------------------------------------------
    const resident = returning ? await reopenProfile(tx, session, returning, personal) : await tx.resident.create({
      data: {
        code: residentCode,
        fullName: personal.fullName,
        type: personal.type,
        status: "ACTIVE",
        gender: personal.gender,
        dateOfBirth: personal.dateOfBirth ?? null,
        bloodGroup: personal.bloodGroup ?? null,
        nationality: personal.nationality ?? "Nepali",
        phone: personal.phone,
        alternatePhone: personal.alternatePhone ?? null,
        email: personal.email ?? null,
        emergencyContactName: personal.emergencyContactName ?? null,
        emergencyContactPhone: personal.emergencyContactPhone ?? null,
        emergencyContactRelation: personal.emergencyContactRelation ?? null,
        institutionName: personal.institutionName ?? null,
        institutionCourse: personal.institutionCourse ?? null,
        institutionYear: personal.institutionYear ?? null,
        institutionPhone: personal.institutionPhone ?? null,
        photoId: personal.photoFileId ?? null,
        notes: personal.notes ?? null,
        createdById: session.user.id,
      },
    });

    await recordIdentity(tx, session, input, resident, distinct);
    if (input.inquiry) await convertAdmission(tx, session, input.inquiry, resident, hostel.id);

    // --- 4. addresses -----------------------------------------------------
    const currentAddress = addresses.currentSameAsPermanent ? addresses.permanent : addresses.current;
    await saveAddress(tx, { residentId: resident.id }, "PERMANENT", addresses.permanent);
    await saveAddress(tx, { residentId: resident.id }, "CURRENT", currentAddress);

    // --- 5. guardian ------------------------------------------------------
    await savePrimaryGuardian(tx, resident.id, guardian);

    // --- 6. identification documents --------------------------------------
    if (identification.documentFileIds.length > 0) {
      await tx.residentDocument.createMany({
        data: identification.documentFileIds.map((fileId) => ({
          residentId: resident.id,
          fileId,
          kind: "IDENTIFICATION",
          identificationType: identification.identificationType,
          identificationNumber: identification.identificationNumber,
          issuedDate: identification.issuedDate ?? null,
          issuedDistrict: identification.issuedDistrict ?? null,
          expiryDate: identification.expiryDate ?? null,
          verificationStatus: "PENDING",
        })),
      });
    }

    if (personal.photoFileId) {
      await tx.residentDocument.create({
        data: {
          residentId: resident.id,
          fileId: personal.photoFileId,
          kind: "RESIDENT_PHOTO",
          verificationStatus: "VERIFIED",
          verifiedAt: new Date(),
          verifiedById: session.user.id,
        },
      });
    }

    // --- 7. the stay ------------------------------------------------------
    const stayRow = await tx.stay.create({
      data: {
        code: stayCode,
        residentId: resident.id,
        hostelId: allocation.hostelId,
        status: "ACTIVE",
        admissionDate: stay.admissionDate,
        plannedEndDate: stay.plannedEndDate ?? null,
        monthlyRent: stay.monthlyRent,
        securityDeposit: stay.securityDeposit,
        admissionFee: stay.admissionFee,
        billingDay: stay.billingDay,
        agreementNotes: stay.agreementNotes ?? null,
        agreementFileId: stay.agreementFileId ?? null,
        createdById: session.user.id,
      },
    });

    // --- 8. the bed assignment -------------------------------------------
    /* If a competing admission won the bed since step 1, the partial unique
       index rejects this insert and the whole transaction rolls back. */
    const assignment = await tx.bedAssignment.create({
      data: {
        stayId: stayRow.id,
        bedId: bed.id,
        status: "ACTIVE",
        assignedFrom: stay.admissionDate,
        monthlyRent: stay.monthlyRent,
        assignedById: session.user.id,
      },
    });

    await tx.bed.update({ where: { id: bed.id }, data: { status: "OCCUPIED" } });

    // --- 9. meal subscription ---------------------------------------------
    if (mealPlan) {
      await tx.mealSubscription.create({
        data: {
          residentId: resident.id,
          stayId: stayRow.id,
          mealPlanId: mealPlan.id,
          status: "ACTIVE",
          startDate: stay.admissionDate,
          monthlyCharge: mealPlan.monthlyCharge,
          optOutBreakfast: meals.optOutBreakfast,
          optOutLunch: meals.optOutLunch,
          optOutSnacks: meals.optOutSnacks,
          optOutDinner: meals.optOutDinner,
        },
      });
    }

    // --- 10. opening invoice ----------------------------------------------
    const items = buildInvoiceItems({
      stay,
      mealPlan,
      roomNumber: bed.room.number,
      bedLabel: bed.label,
    });
    const subtotal = sum(items.map((i) => i.lineTotal));

    /* VAT is not charged on hostel accommodation for residents by default; the
       rate is a per-invoice snapshot so enabling it later cannot rewrite
       invoices already issued. */
    const grandTotal = subtotal;

    const invoice = await tx.invoice.create({
      data: {
        number: invoiceNumber,
        residentId: resident.id,
        stayId: stayRow.id,
        status: "ISSUED",
        issueDate: stay.admissionDate,
        dueDate: billing.firstDueDate,
        periodStart: stay.admissionDate,
        periodEnd: addMonths(stay.admissionDate, 1),
        subtotal,
        discountTotal: ZERO,
        taxableAmount: ZERO,
        taxRate: "0.00",
        taxTotal: ZERO,
        grandTotal,
        amountPaid: ZERO,
        balance: grandTotal,
        notes: `Admission charges for ${resident.fullName}.`,
        issuedAt: new Date(),
        issuedById: session.user.id,
        createdById: session.user.id,
        items: { create: items },
      },
      include: { items: true },
    });

    // --- 11. payment plan --------------------------------------------------
    const amounts =
      billing.type === "ONE_SHOT"
        ? [grandTotal]
        : billing.amounts.length === billing.installmentCount
          ? billing.amounts
          : splitEvenly(grandTotal, billing.installmentCount);

    /* The rule the brief is explicit about: installments must reconcile to the
       invoice grand total exactly. Checked here in integer paisa, before any
       installment row exists. */
    assertReconciles(amounts, grandTotal, "Payment installments");

    const paymentPlan = await tx.paymentPlan.create({
      data: {
        invoiceId: invoice.id,
        stayId: stayRow.id,
        type: billing.type,
        status: "ACTIVE",
        totalAmount: grandTotal,
        installmentCount: amounts.length,
        createdById: session.user.id,
        installments: {
          create: amounts.map((amount, index) => ({
            sequence: index + 1,
            amount,
            amountPaid: ZERO,
            status: "PENDING",
            dueDate: addMonths(billing.firstDueDate, index),
          })),
        },
      },
      include: { installments: { orderBy: { sequence: "asc" } } },
    });

    // --- 12. audit ---------------------------------------------------------
    await recordAudit({
      tx,
      session,
      action: "ADMISSION",
      entity: "Stay",
      entityId: stayRow.id,
      summary: `${returning ? "Readmitted" : "Admitted"} ${resident.fullName} (${residentCode}) to room ${bed.room.number}, bed ${bed.label}`,
      metadata: {
        residentId: resident.id,
        residentCode,
        readmission: Boolean(returning),
        stayCode,
        bedId: bed.id,
        roomNumber: bed.room.number,
        bedLabel: bed.label,
        invoiceNumber,
        grandTotal,
        paymentPlan: billing.type,
        installments: amounts.length,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "ROOM_ASSIGNMENT",
      entity: "BedAssignment",
      entityId: assignment.id,
      summary: `Bed ${bed.label} in room ${bed.room.number} assigned to ${resident.fullName}`,
    });

    return {
      readmitted: Boolean(returning),
      resident: { id: resident.id, code: resident.code, fullName: resident.fullName },
      stay: { id: stayRow.id, code: stayRow.code },
      bed: { id: bed.id, label: bed.label, roomNumber: bed.room.number },
      invoice: {
        id: invoice.id,
        number: invoice.number,
        grandTotal: String(invoice.grandTotal),
        dueDate: invoice.dueDate,
        items: invoice.items.map((i) => ({
          chargeType: i.chargeType,
          description: i.description,
          lineTotal: String(i.lineTotal),
        })),
      },
      paymentPlan: {
        type: paymentPlan.type,
        installments: paymentPlan.installments.map((i) => ({
          sequence: i.sequence,
          amount: String(i.amount),
          dueDate: i.dueDate,
        })),
      },
    };
  });
}

/**
 * Previews what admission would create, without writing anything.
 * Powers the wizard's Preview step, so the operator sees the real numbers
 * rather than a hand-rolled approximation that could drift from the service.
 */
export async function previewAdmission(input) {
  const { stay, meals, allocation, billing } = input;

  const [bed, mealPlan] = await Promise.all([
    db.bed.findUnique({
      where: { id: allocation.bedId },
      include: { room: { select: { number: true, roomType: { select: { name: true } } } } },
    }),
    meals.mealPlanId ? db.mealPlan.findUnique({ where: { id: meals.mealPlanId } }) : null,
  ]);

  if (!bed) throw notFound("Bed");

  const items = buildInvoiceItems({
    stay,
    mealPlan,
    roomNumber: bed.room.number,
    bedLabel: bed.label,
  });
  const grandTotal = sum(items.map((i) => i.lineTotal));

  const amounts =
    billing.type === "ONE_SHOT"
      ? [grandTotal]
      : billing.amounts.length === billing.installmentCount
        ? billing.amounts
        : splitEvenly(grandTotal, billing.installmentCount);

  assertReconciles(amounts, grandTotal, "Payment installments");

  return {
    room: bed.room.number,
    roomType: bed.room.roomType.name,
    bedLabel: bed.label,
    mealPlanName: mealPlan?.name ?? null,
    items,
    grandTotal,
    monthlyRecurring: add(stay.monthlyRent, mealPlan ? String(mealPlan.monthlyCharge) : ZERO),
    installments: amounts.map((amount, index) => ({
      sequence: index + 1,
      amount,
      dueDate: addMonths(billing.firstDueDate, index),
    })),
  };
}
