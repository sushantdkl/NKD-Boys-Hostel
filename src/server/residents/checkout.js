import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { forbidden, notFound, ruleViolation } from "@/server/result";
import { sessionHas } from "@/server/auth";
import { isPositive, sum, ZERO } from "@/server/money";

/* ==========================================================================
   CHECKOUT / REMOVAL

   Residents are NEVER deleted. Checkout closes the stay, releases the bed and
   frees it for reletting, while every invoice, payment, attendance event and
   document stays exactly where it was. A former resident's financial history
   has to remain answerable years later.

   An outstanding balance does not silently block or silently pass. The operator
   must choose:

     RECOVER             - the money has been collected; nothing is written off
     CONTINUE_WITH_DUE   - leave with a balance owing, permission-gated

   Either way the balance at the moment of checkout is snapshotted onto the
   stay, so the decision is legible long after the fact.
   ========================================================================== */

/** What the operator needs to see before confirming. Read-only. */
export async function getCheckoutPreview(stayId) {
  const stay = await db.stay.findUnique({
    where: { id: stayId },
    include: {
      resident: { select: { id: true, code: true, fullName: true, phone: true, status: true } },
      hostel: { select: { id: true, name: true } },
      bedAssignments: {
        where: { status: "ACTIVE" },
        include: { bed: { include: { room: { select: { number: true } } } } },
      },
      invoices: {
        where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
        orderBy: { dueDate: "asc" },
        select: { id: true, number: true, dueDate: true, grandTotal: true, amountPaid: true, balance: true, status: true },
      },
      mealSubscriptions: { where: { status: "ACTIVE" }, select: { id: true } },
    },
  });

  if (!stay) throw notFound("Stay");

  const outstanding = stay.invoices.length ? sum(stay.invoices.map((i) => String(i.balance))) : ZERO;

  /* A refundable deposit is money owed BACK to the resident; showing it beside
     the outstanding balance stops an operator recovering the gross figure. */
  const deposit = String(stay.securityDeposit);

  return {
    stay: {
      id: stay.id,
      code: stay.code,
      status: stay.status,
      admissionDate: stay.admissionDate,
      plannedEndDate: stay.plannedEndDate,
      monthlyRent: String(stay.monthlyRent),
      securityDeposit: deposit,
    },
    resident: stay.resident,
    hostel: stay.hostel,
    bed: stay.bedAssignments[0]
      ? {
          id: stay.bedAssignments[0].bed.id,
          label: stay.bedAssignments[0].bed.label,
          roomNumber: stay.bedAssignments[0].bed.room.number,
          assignmentId: stay.bedAssignments[0].id,
        }
      : null,
    openInvoices: stay.invoices.map((i) => ({
      id: i.id,
      number: i.number,
      dueDate: i.dueDate,
      grandTotal: String(i.grandTotal),
      amountPaid: String(i.amountPaid),
      balance: String(i.balance),
      status: i.status,
    })),
    outstanding,
    hasOutstanding: isPositive(outstanding),
    depositRefundable: deposit,
    activeMealSubscriptions: stay.mealSubscriptions.length,
  };
}

/**
 * Closes a stay. Transactional: the bed is only freed if every other write
 * succeeds, so a bed can never be released from a stay that stayed open.
 *
 * @param {object} input   a `checkoutSchema`-validated payload
 * @param {object} session from getSession()
 */
export async function checkoutResident(input, session) {
  const { stayId, checkoutDate, remarks, proofFileId, outstandingHandling, bedStatusAfter } = input;

  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Stay" WHERE id = ${stayId} FOR UPDATE`;
    const stay = await tx.stay.findUnique({
      where: { id: stayId },
      include: {
        resident: { select: { id: true, code: true, fullName: true } },
        bedAssignments: {
          where: { status: "ACTIVE" },
          include: { bed: { include: { room: { select: { number: true } } } } },
        },
        invoices: {
          where: { status: { in: ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] } },
          select: { id: true, balance: true },
        },
      },
    });

    if (!stay || (session.user.hostelId && stay.hostelId !== session.user.hostelId)) throw notFound("Stay");
    if (stay.status === "COMPLETED") throw ruleViolation("That stay has already been closed.");
    if (stay.status === "CANCELLED") throw ruleViolation("That stay was cancelled and cannot be checked out.");
    if (checkoutDate < stay.admissionDate) {
      throw ruleViolation("The checkout date cannot be before the admission date.");
    }

    const outstanding = stay.invoices.length ? sum(stay.invoices.map((i) => String(i.balance))) : ZERO;
    const hasOutstanding = isPositive(outstanding);

    // --- the outstanding-balance decision ---------------------------------
    if (hasOutstanding) {
      if (outstandingHandling === "NONE") {
        throw ruleViolation(
          `${stay.resident.fullName} still owes Rs. ${outstanding}. Recover the money or choose to continue with the balance outstanding.`
        );
      }
      if (outstandingHandling === "CONTINUE_WITH_DUE" && !sessionHas(session, "residents.resident.checkout_with_dues")) {
        throw forbidden("You do not have permission to check out a resident who still owes money.");
      }
      if (outstandingHandling === "RECOVER") {
        /* RECOVER asserts the money is already collected. If a balance is still
           showing, the payment was not recorded - refuse rather than write off
           silently. */
        throw ruleViolation(
          `Rs. ${outstanding} is still outstanding. Record the payment first, then check out.`
        );
      }
    }

    // --- close the stay ----------------------------------------------------
    const updatedStay = await tx.stay.update({
      where: { id: stay.id },
      data: {
        status: "COMPLETED",
        actualCheckoutDate: checkoutDate,
        checkoutRemarks: remarks,
        checkoutProofFileId: proofFileId ?? null,
        checkoutById: session.user.id,
        outstandingAtCheckout: outstanding,
        checkedOutWithDues: hasOutstanding && outstandingHandling === "CONTINUE_WITH_DUE",
      },
    });

    // --- release the bed ---------------------------------------------------
    const assignment = stay.bedAssignments[0] ?? null;
    if (assignment) {
      if (checkoutDate < assignment.assignedFrom) throw ruleViolation("Checkout cannot precede the current assignment.");
      await tx.bedAssignment.update({
        where: { id: assignment.id },
        data: {
          status: "RELEASED",
          releasedAt: checkoutDate,
          releaseReason: remarks.slice(0, 500),
          releasedById: session.user.id,
        },
      });

      /* The bed becomes sellable again only once housekeeping has been through
         it, so it lands in the state the operator selected rather than snapping
         straight back to AVAILABLE. */
      await tx.bed.update({ where: { id: assignment.bed.id }, data: { status: bedStatusAfter } });

      /* Queue the turnover clean, so the bed map and housekeeping agree. */
      await tx.housekeepingTask.create({
        data: {
          hostelId: stay.hostelId,
          roomId: assignment.bed.roomId,
          bedId: assignment.bed.id,
          type: "CHECKOUT_CLEAN",
          status: "PENDING",
          priority: "HIGH",
          scheduledFor: checkoutDate,
          notes: `Turnover after ${stay.resident.fullName} checked out.`,
        },
      });
    }

    // --- stop recurring obligations ---------------------------------------
    await tx.mealSubscription.updateMany({
      where: { stayId: stay.id, status: "ACTIVE" },
      data: { status: "CANCELLED", endDate: checkoutDate },
    });

    /* The resident record itself is retained. Only their status moves, so their
       history remains queryable and they can be re-admitted later. */
    await tx.resident.update({
      where: { id: stay.residentId },
      data: { status: "CHECKED_OUT" },
    });

    // --- audit -------------------------------------------------------------
    await recordAudit({
      tx,
      session,
      action: "CHECKOUT",
      entity: "Stay",
      entityId: stay.id,
      summary:
        `Checked out ${stay.resident.fullName} (${stay.resident.code})` +
        (assignment ? ` from room ${assignment.bed.room.number}, bed ${assignment.bed.label}` : "") +
        (hasOutstanding ? ` with Rs. ${outstanding} outstanding` : ""),
      metadata: {
        stayCode: stay.code,
        checkoutDate,
        outstanding,
        outstandingHandling,
        bedStatusAfter,
        withDues: hasOutstanding && outstandingHandling === "CONTINUE_WITH_DUE",
      },
    });

    if (assignment) {
      await recordAudit({
        tx,
        session,
        action: "BED_RELEASE",
        entity: "BedAssignment",
        entityId: assignment.id,
        summary: `Bed ${assignment.bed.label} in room ${assignment.bed.room.number} released and marked ${bedStatusAfter
          .toLowerCase()
          .replace(/_/g, " ")}`,
      });
    }

    return {
      stay: { id: updatedStay.id, code: updatedStay.code, checkoutDate },
      resident: stay.resident,
      bed: assignment
        ? { label: assignment.bed.label, roomNumber: assignment.bed.room.number, statusAfter: bedStatusAfter }
        : null,
      outstanding,
      checkedOutWithDues: updatedStay.checkedOutWithDues,
    };
  });
}

/**
 * Moves an active stay to a different bed, preserving the history of where the
 * resident has slept: the old assignment is RELEASED, a new one opened.
 */
export async function transferBed(input, session) {
  const { stayId, toBedId, effectiveFrom, reason } = input;

  return db.transaction(async (tx) => {
    await tx.sql`SELECT id FROM "Stay" WHERE id = ${stayId} FOR UPDATE`;
    const stay = await tx.stay.findUnique({
      where: { id: stayId },
      include: {
        resident: { select: { fullName: true, gender: true } },
        bedAssignments: {
          where: { status: "ACTIVE" },
          include: { bed: { include: { room: { select: { number: true } } } } },
        },
      },
    });

    if (!stay || (session.user.hostelId && stay.hostelId !== session.user.hostelId)) throw notFound("Stay");
    if (stay.status !== "ACTIVE" && stay.status !== "NOTICE_PERIOD") {
      throw ruleViolation("Only an open stay can be transferred.");
    }

    await tx.sql`SELECT b.id FROM "Bed" b JOIN "Room" r ON r.id = b."roomId"
      WHERE b.id = ${toBedId} FOR UPDATE OF r, b`;
    const target = await tx.bed.findUnique({
      where: { id: toBedId },
      include: {
        room: { select: { id: true, number: true, status: true, capacity: true, archivedAt: true, hostelId: true, genderAllowance: true } },
        assignments: { where: { status: "ACTIVE" }, select: { id: true } },
      },
    });

    if (!target || target.archivedAt || target.room.archivedAt || target.room.hostelId !== stay.hostelId) throw notFound("Bed");
    if (target.room.genderAllowance !== "MIXED" && target.room.genderAllowance !== stay.resident.gender) {
      throw ruleViolation("The resident does not meet this room’s eligibility criteria.");
    }
    if (target.assignments.length > 0) throw ruleViolation("That bed is already occupied.");
    if (target.room.status !== "ACTIVE") throw ruleViolation(`Room ${target.room.number} is not in service.`);
    if (target.status !== "AVAILABLE") {
      throw ruleViolation(`Bed ${target.label} is ${target.status.toLowerCase().replace(/_/g, " ")}.`);
    }

    const current = stay.bedAssignments[0] ?? null;
    if (!current || effectiveFrom < current.assignedFrom) throw ruleViolation("Transfer requires an active assignment on that date.");
    if (current?.bedId === toBedId) throw ruleViolation("The resident is already in that bed.");

    /* Capacity is a room-level ceiling and applies to transfers exactly as it
       does to admissions. Without this, a room with more bed rows than its
       stated capacity could be filled past it one transfer at a time. The
       resident's own outgoing assignment is excluded, so moving between two
       beds in the same full room is still allowed. */
    const activeInTargetRoom = await tx.bedAssignment.count({
      where: {
        status: "ACTIVE",
        bed: { roomId: target.room.id },
        ...(current ? { NOT: { id: current.id } } : {}),
      },
    });
    if (activeInTargetRoom >= target.room.capacity) {
      throw ruleViolation(
        `Room ${target.room.number} is at its capacity of ${target.room.capacity}. Free a bed there first.`
      );
    }

    if (current) {
      await tx.bedAssignment.update({
        where: { id: current.id },
        data: {
          status: "RELEASED",
          releasedAt: effectiveFrom,
          releaseReason: reason,
          releasedById: session.user.id,
        },
      });
      await tx.bed.update({ where: { id: current.bedId }, data: { status: "BED_STRIPPED" } });
    }

    const assignment = await tx.bedAssignment.create({
      data: {
        stayId: stay.id,
        bedId: target.id,
        status: "ACTIVE",
        assignedFrom: effectiveFrom,
        monthlyRent: stay.monthlyRent,
        notes: reason,
        assignedById: session.user.id,
      },
    });

    await tx.bed.update({ where: { id: target.id }, data: { status: "OCCUPIED" } });

    await recordAudit({
      tx,
      session,
      action: "ROOM_ASSIGNMENT",
      entity: "BedAssignment",
      entityId: assignment.id,
      summary:
        `Transferred ${stay.resident.fullName}` +
        (current ? ` from room ${current.bed.room.number}, bed ${current.bed.label}` : "") +
        ` to room ${target.room.number}, bed ${target.label}`,
      metadata: { reason, effectiveFrom },
    });

    return {
      from: current ? { roomNumber: current.bed.room.number, bedLabel: current.bed.label } : null,
      to: { roomNumber: target.room.number, bedLabel: target.label },
    };
  });
}
