import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { nextNumber, SequenceKey } from "@/server/numbering";
import { notFound, ruleViolation } from "@/server/result";
import { add, multiply, sum, ZERO } from "@/server/money";

/* ==========================================================================
   COMPLAINTS, MAINTENANCE, HOUSEKEEPING & LAUNDRY

   Complaints follow the lifecycle the brief specifies:

     OPEN -> ASSIGNED -> IN_PROGRESS -> WAITING -> RESOLVED -> CLOSED
                                                          \-> CANCELLED

   Transitions are checked against that graph rather than letting any status
   be set from any other, because "resolved" arriving before anyone was
   assigned is how a complaint log stops meaning anything.
   ========================================================================== */

const COMPLAINT_NEXT = {
  OPEN: ["ASSIGNED", "IN_PROGRESS", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS", "WAITING", "RESOLVED", "CANCELLED"],
  IN_PROGRESS: ["WAITING", "RESOLVED", "CANCELLED"],
  WAITING: ["IN_PROGRESS", "RESOLVED", "CANCELLED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: [],
  CANCELLED: [],
};

const MAINTENANCE_NEXT = {
  REQUESTED: ["SCHEDULED", "IN_PROGRESS", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "ON_HOLD", "CANCELLED"],
  IN_PROGRESS: ["ON_HOLD", "COMPLETED", "CANCELLED"],
  ON_HOLD: ["IN_PROGRESS", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

const HOUSEKEEPING_NEXT = {
  PENDING: ["ASSIGNED", "IN_PROGRESS", "SKIPPED"],
  ASSIGNED: ["IN_PROGRESS", "COMPLETED", "SKIPPED"],
  IN_PROGRESS: ["COMPLETED", "SKIPPED"],
  COMPLETED: ["VERIFIED"],
  VERIFIED: [],
  SKIPPED: ["PENDING"],
};

const LAUNDRY_NEXT = {
  RECEIVED: ["WASHING", "CANCELLED"],
  WASHING: ["DRYING", "CANCELLED"],
  DRYING: ["IRONING", "READY", "CANCELLED"],
  IRONING: ["READY", "CANCELLED"],
  READY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

function assertTransition(graph, from, to, label) {
  if (!graph[from]?.includes(to)) {
    throw ruleViolation(
      `${label} cannot go from ${from.toLowerCase().replace(/_/g, " ")} to ${to.toLowerCase().replace(/_/g, " ")}.`
    );
  }
}

/* --------------------------------------------------------------------------
   Complaints
   -------------------------------------------------------------------------- */

export async function listComplaints({ status } = {}) {
  const complaints = await db.complaint.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "desc" }],
    include: {
      resident: { select: { id: true, code: true, fullName: true } },
      room: { select: { id: true, number: true } },
      assignedTo: { select: { id: true, fullName: true } },
      createdBy: { select: { fullName: true } },
      attachments: { select: { id: true, originalName: true } },
      maintenance: { select: { id: true, code: true, status: true } },
    },
  });

  return complaints.map((c) => ({
    id: c.id,
    code: c.code,
    status: c.status,
    category: c.category,
    priority: c.priority,
    title: c.title,
    description: c.description,
    resolution: c.resolution,
    cost: c.cost ? String(c.cost) : null,
    createdAt: c.createdAt,
    assignedAt: c.assignedAt,
    resolvedAt: c.resolvedAt,
    closedAt: c.closedAt,
    waitingReason: c.waitingReason,
    residentId: c.resident?.id ?? null,
    residentName: c.resident?.fullName ?? null,
    residentCode: c.resident?.code ?? null,
    roomNumber: c.room?.number ?? null,
    assignedToId: c.assignedTo?.id ?? null,
    assignedToName: c.assignedTo?.fullName ?? null,
    createdByName: c.createdBy?.fullName ?? null,
    attachments: c.attachments.map((a) => ({ id: a.id, name: a.originalName })),
    maintenance: c.maintenance.map((m) => ({ id: m.id, code: m.code, status: m.status })),
    ageDays: Math.floor((Date.now() - new Date(c.createdAt)) / 86400000),
  }));
}

export async function createComplaint(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const code = await nextNumber(tx, { organizationId, key: SequenceKey.COMPLAINT });

    const complaint = await tx.complaint.create({
      data: {
        code,
        hostelId: input.hostelId,
        residentId: input.residentId ?? null,
        roomId: input.roomId ?? null,
        status: "OPEN",
        category: input.category,
        priority: input.priority,
        title: input.title,
        description: input.description,
        createdById: session.user.id,
        ...(input.attachmentFileIds.length
          ? { attachments: { connect: input.attachmentFileIds.map((id) => ({ id })) } }
          : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "Complaint",
      entityId: complaint.id,
      summary: `Logged complaint ${code}: ${input.title}`,
      metadata: { category: input.category, priority: input.priority },
    });

    return complaint;
  });
}

export async function transitionComplaint(input, session) {
  return db.transaction(async (tx) => {
    const complaint = await tx.complaint.findUnique({
      where: { id: input.complaintId },
      include: { assignedTo: { select: { fullName: true } } },
    });
    if (!complaint) throw notFound("Complaint");

    assertTransition(COMPLAINT_NEXT, complaint.status, input.status, `Complaint ${complaint.code}`);

    if (input.status === "RESOLVED" && !input.resolution) {
      throw ruleViolation("Say how the complaint was resolved before closing it out.");
    }
    if (input.status === "WAITING" && !input.waitingReason) {
      throw ruleViolation("Say what the complaint is waiting on.");
    }

    const now = new Date();
    const updated = await tx.complaint.update({
      where: { id: complaint.id },
      data: {
        status: input.status,
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId ?? null } : {}),
        ...(input.status === "ASSIGNED" ? { assignedAt: now } : {}),
        ...(input.status === "IN_PROGRESS" && !complaint.startedAt ? { startedAt: now } : {}),
        ...(input.status === "WAITING" ? { waitingReason: input.waitingReason } : {}),
        ...(input.status === "RESOLVED" ? { resolvedAt: now, resolution: input.resolution } : {}),
        ...(input.status === "CLOSED" ? { closedAt: now } : {}),
        ...(input.status === "CANCELLED" ? { cancelledAt: now } : {}),
        ...(input.cost !== undefined ? { cost: input.cost ?? null } : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "Complaint",
      entityId: complaint.id,
      summary: `Complaint ${complaint.code} moved to ${input.status.toLowerCase().replace(/_/g, " ")}`,
      before: { status: complaint.status },
      after: { status: updated.status },
      metadata: { resolution: input.resolution ?? null },
    });

    return updated;
  });
}

/* --------------------------------------------------------------------------
   Maintenance
   -------------------------------------------------------------------------- */

export async function listMaintenance({ status } = {}) {
  const requests = await db.maintenanceRequest.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { priority: "desc" }, { createdAt: "desc" }],
    include: {
      room: { select: { id: true, number: true } },
      complaint: { select: { id: true, code: true } },
      assignedTo: { select: { id: true, fullName: true } },
      createdBy: { select: { fullName: true } },
    },
  });

  return requests.map((m) => ({
    id: m.id,
    code: m.code,
    status: m.status,
    origin: m.origin,
    priority: m.priority,
    title: m.title,
    description: m.description,
    resolution: m.resolution,
    onHoldReason: m.onHoldReason,
    estimatedCost: m.estimatedCost ? String(m.estimatedCost) : null,
    actualCost: m.actualCost ? String(m.actualCost) : null,
    scheduledFor: m.scheduledFor,
    startedAt: m.startedAt,
    completedAt: m.completedAt,
    createdAt: m.createdAt,
    roomNumber: m.room?.number ?? null,
    complaintCode: m.complaint?.code ?? null,
    assignedToId: m.assignedTo?.id ?? null,
    assignedToName: m.assignedTo?.fullName ?? null,
    createdByName: m.createdBy?.fullName ?? null,
  }));
}

export async function createMaintenance(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const code = await nextNumber(tx, { organizationId, key: SequenceKey.MAINTENANCE });

    const request = await tx.maintenanceRequest.create({
      data: {
        code,
        roomId: input.roomId ?? null,
        complaintId: input.complaintId ?? null,
        origin: input.origin,
        status: input.scheduledFor ? "SCHEDULED" : "REQUESTED",
        priority: input.priority,
        title: input.title,
        description: input.description,
        assignedToId: input.assignedToId ?? null,
        scheduledFor: input.scheduledFor ?? null,
        estimatedCost: input.estimatedCost ?? null,
        createdById: session.user.id,
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "MaintenanceRequest",
      entityId: request.id,
      summary: `Raised maintenance ${code}: ${input.title}`,
      metadata: { origin: input.origin, priority: input.priority },
    });

    return request;
  });
}

export async function transitionMaintenance(input, session) {
  return db.transaction(async (tx) => {
    const request = await tx.maintenanceRequest.findUnique({ where: { id: input.maintenanceRequestId } });
    if (!request) throw notFound("Maintenance request");

    assertTransition(MAINTENANCE_NEXT, request.status, input.status, `Maintenance ${request.code}`);

    if (input.status === "COMPLETED" && !input.resolution) {
      throw ruleViolation("Record what was done before marking the work complete.");
    }
    if (input.status === "ON_HOLD" && !input.onHoldReason) {
      throw ruleViolation("Say what the work is held up on.");
    }

    const now = new Date();
    const updated = await tx.maintenanceRequest.update({
      where: { id: request.id },
      data: {
        status: input.status,
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId ?? null } : {}),
        ...(input.scheduledFor ? { scheduledFor: input.scheduledFor } : {}),
        ...(input.status === "IN_PROGRESS" && !request.startedAt ? { startedAt: now } : {}),
        ...(input.status === "ON_HOLD" ? { onHoldReason: input.onHoldReason } : {}),
        ...(input.status === "COMPLETED" ? { completedAt: now, resolution: input.resolution } : {}),
        ...(input.actualCost !== undefined ? { actualCost: input.actualCost ?? null } : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "MaintenanceRequest",
      entityId: request.id,
      summary: `Maintenance ${request.code} moved to ${input.status.toLowerCase().replace(/_/g, " ")}`,
      before: { status: request.status },
      after: { status: updated.status },
    });

    return updated;
  });
}

/* --------------------------------------------------------------------------
   Housekeeping
   -------------------------------------------------------------------------- */

export async function listHousekeeping({ date, status } = {}) {
  const day = date ? new Date(date) : null;
  const start = day ? new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())) : null;
  const end = start ? new Date(start.getTime() + 86400000 - 1) : null;

  const tasks = await db.housekeepingTask.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(start ? { scheduledFor: { gte: start, lte: end } } : {}),
    },
    orderBy: [{ scheduledFor: "asc" }, { priority: "desc" }],
    include: {
      room: { select: { id: true, number: true } },
      bed: { select: { label: true } },
      assignedTo: { select: { id: true, fullName: true } },
      verifiedBy: { select: { fullName: true } },
    },
  });

  return tasks.map((t) => ({
    id: t.id,
    type: t.type,
    status: t.status,
    priority: t.priority,
    scheduledFor: t.scheduledFor,
    startedAt: t.startedAt,
    completedAt: t.completedAt,
    verifiedAt: t.verifiedAt,
    notes: t.notes,
    skipReason: t.skipReason,
    roomId: t.room?.id ?? null,
    roomNumber: t.room?.number ?? null,
    bedLabel: t.bed?.label ?? null,
    assignedToId: t.assignedTo?.id ?? null,
    assignedToName: t.assignedTo?.fullName ?? null,
    verifiedByName: t.verifiedBy?.fullName ?? null,
  }));
}

export async function createHousekeepingTask(input, session) {
  return db.transaction(async (tx) => {
    const task = await tx.housekeepingTask.create({
      data: {
        hostelId: input.hostelId,
        roomId: input.roomId ?? null,
        bedId: input.bedId ?? null,
        type: input.type,
        status: input.assignedToId ? "ASSIGNED" : "PENDING",
        priority: input.priority,
        scheduledFor: input.scheduledFor,
        assignedToId: input.assignedToId ?? null,
        notes: input.notes ?? null,
      },
      include: { room: { select: { number: true } } },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "HousekeepingTask",
      entityId: task.id,
      summary: `Scheduled ${input.type.toLowerCase().replace(/_/g, " ")}${
        task.room ? ` for room ${task.room.number}` : ""
      }`,
    });

    return task;
  });
}

/** One task per active room for a day, skipping rooms already covered. */
export async function generateDailyTasks(input, session) {
  const day = new Date(input.scheduledFor);
  const start = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
  const end = new Date(start.getTime() + 86400000 - 1);

  return db.transaction(async (tx) => {
    const rooms = await tx.room.findMany({
      where: { hostelId: input.hostelId, status: "ACTIVE", archivedAt: null },
      select: { id: true, number: true },
      orderBy: { number: "asc" },
    });

    const existing = await tx.housekeepingTask.findMany({
      where: { hostelId: input.hostelId, scheduledFor: { gte: start, lte: end }, type: input.type },
      select: { roomId: true },
    });
    const covered = new Set(existing.map((t) => t.roomId));

    const toCreate = rooms.filter((r) => !covered.has(r.id));
    if (toCreate.length === 0) {
      return { created: 0, skipped: rooms.length };
    }

    await tx.housekeepingTask.createMany({
      data: toCreate.map((room) => ({
        hostelId: input.hostelId,
        roomId: room.id,
        type: input.type,
        status: "PENDING",
        priority: "MEDIUM",
        scheduledFor: start,
      })),
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "HousekeepingTask",
      summary: `Generated ${toCreate.length} ${input.type.toLowerCase().replace(/_/g, " ")} task(s) for ${start
        .toISOString()
        .slice(0, 10)}`,
      metadata: { created: toCreate.length, skipped: covered.size },
    });

    return { created: toCreate.length, skipped: covered.size };
  });
}

export async function transitionHousekeeping(input, session) {
  return db.transaction(async (tx) => {
    const task = await tx.housekeepingTask.findUnique({
      where: { id: input.taskId },
      include: { room: { select: { number: true } }, bed: { select: { id: true, label: true } } },
    });
    if (!task) throw notFound("Task");

    assertTransition(HOUSEKEEPING_NEXT, task.status, input.status, "That task");

    if (input.status === "SKIPPED" && !input.skipReason) {
      throw ruleViolation("Say why the clean was skipped.");
    }

    const now = new Date();
    const updated = await tx.housekeepingTask.update({
      where: { id: task.id },
      data: {
        status: input.status,
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId ?? null } : {}),
        ...(input.status === "IN_PROGRESS" && !task.startedAt ? { startedAt: now } : {}),
        ...(input.status === "COMPLETED" ? { completedAt: now } : {}),
        ...(input.status === "VERIFIED" ? { verifiedAt: now, verifiedById: session.user.id } : {}),
        ...(input.status === "SKIPPED" ? { skipReason: input.skipReason } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    /* Completing a clean is the natural moment for the bed to become sellable
       again, which is what connects housekeeping to the bed map. */
    if (input.bedStatusAfter && task.bed) {
      await tx.bed.update({ where: { id: task.bed.id }, data: { status: input.bedStatusAfter } });
    }

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "HousekeepingTask",
      entityId: task.id,
      summary:
        `${task.type.toLowerCase().replace(/_/g, " ")}${task.room ? ` for room ${task.room.number}` : ""}` +
        ` moved to ${input.status.toLowerCase()}`,
      metadata: { bedStatusAfter: input.bedStatusAfter ?? null },
    });

    return updated;
  });
}

export async function getHousekeepingSummary({ date } = {}) {
  return summarizeHousekeeping(await listHousekeeping({ date: date ?? new Date() }));
}

export function summarizeHousekeeping(tasks) {
  return {
    total: tasks.length,
    pending: tasks.filter((t) => t.status === "PENDING").length,
    inProgress: tasks.filter((t) => t.status === "IN_PROGRESS" || t.status === "ASSIGNED").length,
    completed: tasks.filter((t) => t.status === "COMPLETED").length,
    verified: tasks.filter((t) => t.status === "VERIFIED").length,
    skipped: tasks.filter((t) => t.status === "SKIPPED").length,
  };
}

/* --------------------------------------------------------------------------
   Laundry
   -------------------------------------------------------------------------- */

export async function listLaundry({ status } = {}) {
  const orders = await db.laundryOrder.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: "asc" }, { receivedAt: "desc" }],
    include: {
      resident: { select: { id: true, code: true, fullName: true } },
      items: true,
      createdBy: { select: { fullName: true } },
    },
  });

  return orders.map((o) => ({
    id: o.id,
    code: o.code,
    status: o.status,
    receivedAt: o.receivedAt,
    expectedDeliveryAt: o.expectedDeliveryAt,
    deliveredAt: o.deliveredAt,
    invoicedAt: o.invoicedAt,
    totalAmount: String(o.totalAmount),
    notes: o.notes,
    residentId: o.resident.id,
    residentCode: o.resident.code,
    residentName: o.resident.fullName,
    createdByName: o.createdBy?.fullName ?? null,
    itemCount: o.items.reduce((t, i) => t + i.quantity, 0),
    items: o.items.map((i) => ({
      id: i.id,
      description: i.description,
      quantity: i.quantity,
      unitPrice: String(i.unitPrice),
      lineTotal: String(i.lineTotal),
    })),
  }));
}

export async function listLaundryPrices() {
  const prices = await db.laundryItemPrice.findMany({ orderBy: { name: "asc" } });
  return prices.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    category: p.category,
    unitPrice: String(p.unitPrice),
    turnaroundHours: p.turnaroundHours,
    isActive: p.isActive,
  }));
}

export async function createLaundryOrder(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const resident = await tx.resident.findUnique({
      where: { id: input.residentId },
      select: { id: true, fullName: true, status: true },
    });
    if (!resident) throw notFound("Resident");
    if (resident.status === "CHECKED_OUT") throw ruleViolation(`${resident.fullName} has checked out.`);

    const lines = input.items.map((item) => ({
      ...item,
      lineTotal: multiply(item.unitPrice, item.quantity),
    }));
    const totalAmount = sum(lines.map((l) => l.lineTotal));

    const code = await nextNumber(tx, { organizationId, key: SequenceKey.LAUNDRY });

    /* Turnaround comes from the slowest item on the ticket. */
    const priceIds = lines.map((l) => l.itemPriceId).filter(Boolean);
    const prices = priceIds.length
      ? await tx.laundryItemPrice.findMany({ where: { id: { in: priceIds } }, select: { turnaroundHours: true } })
      : [];
    const hours = prices.length ? Math.max(...prices.map((p) => p.turnaroundHours)) : 48;

    const order = await tx.laundryOrder.create({
      data: {
        code,
        residentId: resident.id,
        status: "RECEIVED",
        receivedAt: new Date(),
        expectedDeliveryAt: new Date(Date.now() + hours * 3600000),
        totalAmount,
        notes: input.notes ?? null,
        createdById: session.user.id,
        items: {
          create: lines.map((l) => ({
            itemPriceId: l.itemPriceId ?? null,
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            lineTotal: l.lineTotal,
          })),
        },
      },
    });

    await recordAudit({
      tx,
      session,
      action: "CREATE",
      entity: "LaundryOrder",
      entityId: order.id,
      summary: `Took in laundry ${code} for ${resident.fullName} - Rs. ${totalAmount}`,
      metadata: { items: lines.length, totalAmount },
    });

    return order;
  });
}

export async function transitionLaundry(input, session) {
  return db.transaction(async (tx) => {
    const order = await tx.laundryOrder.findUnique({
      where: { id: input.laundryOrderId },
      include: { resident: { select: { fullName: true } } },
    });
    if (!order) throw notFound("Laundry order");

    assertTransition(LAUNDRY_NEXT, order.status, input.status, `Laundry ${order.code}`);

    const updated = await tx.laundryOrder.update({
      where: { id: order.id },
      data: {
        status: input.status,
        ...(input.status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    await recordAudit({
      tx,
      session,
      action: "UPDATE",
      entity: "LaundryOrder",
      entityId: order.id,
      summary: `Laundry ${order.code} for ${order.resident.fullName} moved to ${input.status.toLowerCase()}`,
    });

    return updated;
  });
}

/**
 * Bills delivered laundry that has not yet been invoiced.
 * Charges land on a resident invoice as LAUNDRY lines, and each order is
 * stamped `invoicedAt` so it can never be billed twice.
 */
export async function invoiceLaundry(input, session) {
  const organizationId = session.user.organizationId;

  return db.transaction(async (tx) => {
    const orders = await tx.laundryOrder.findMany({
      where: { residentId: input.residentId, status: "DELIVERED", invoicedAt: null },
      include: { resident: { select: { fullName: true } } },
    });

    if (orders.length === 0) {
      throw ruleViolation("There is no delivered, unbilled laundry for that resident.");
    }

    const total = sum(orders.map((o) => String(o.totalAmount)));
    const number = await nextNumber(tx, { organizationId, key: SequenceKey.INVOICE });
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const invoice = await tx.invoice.create({
      data: {
        number,
        residentId: input.residentId,
        status: "ISSUED",
        issueDate: today,
        dueDate: input.dueDate,
        subtotal: total,
        discountTotal: ZERO,
        taxableAmount: ZERO,
        taxRate: "0.00",
        taxTotal: ZERO,
        grandTotal: total,
        amountPaid: ZERO,
        balance: total,
        notes: `Laundry charges: ${orders.map((o) => o.code).join(", ")}`,
        issuedAt: now,
        issuedById: session.user.id,
        createdById: session.user.id,
        items: {
          create: orders.map((o) => ({
            chargeType: "LAUNDRY",
            description: `Laundry ${o.code}`,
            quantity: "1",
            unitPrice: String(o.totalAmount),
            discountAmount: ZERO,
            lineTotal: String(o.totalAmount),
            laundryOrderId: o.id,
          })),
        },
      },
    });

    await tx.laundryOrder.updateMany({
      where: { id: { in: orders.map((o) => o.id) } },
      data: { invoicedAt: now },
    });

    await recordAudit({
      tx,
      session,
      action: "INVOICE_ISSUE",
      entity: "Invoice",
      entityId: invoice.id,
      summary: `Billed ${orders.length} laundry order(s) to ${orders[0].resident.fullName} on invoice ${number} - Rs. ${total}`,
      metadata: { orders: orders.map((o) => o.code), total },
    });

    return { invoiceId: invoice.id, number, total, orders: orders.length };
  });
}

export async function getOperationsSummary() {
  const [complaints, maintenance, housekeeping, laundry] = await Promise.all([
    db.complaint.groupBy({ by: ["status"], _count: true }),
    db.maintenanceRequest.groupBy({ by: ["status"], _count: true }),
    getHousekeepingSummary({}),
    db.laundryOrder.groupBy({ by: ["status"], _count: true }),
  ]);

  const count = (rows, ...statuses) =>
    rows.filter((r) => statuses.includes(r.status)).reduce((t, r) => t + r._count, 0);

  return {
    openComplaints: count(complaints, "OPEN", "ASSIGNED", "IN_PROGRESS", "WAITING"),
    resolvedComplaints: count(complaints, "RESOLVED", "CLOSED"),
    openMaintenance: count(maintenance, "REQUESTED", "SCHEDULED", "IN_PROGRESS", "ON_HOLD"),
    completedMaintenance: count(maintenance, "COMPLETED"),
    housekeeping,
    laundryInProgress: count(laundry, "RECEIVED", "WASHING", "DRYING", "IRONING"),
    laundryReady: count(laundry, "READY"),
  };
}
