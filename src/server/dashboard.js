import "server-only";
import { db } from "@/server/db";
import { sessionHas, requirePermission } from "./auth";
import { attention } from "./attention";
import { OPEN_STATUSES } from "./billing/invoices";
import { getOccupancyBeds, summarizeBeds } from "./rooms/queries";

const conditions = {
  AVAILABLE: ["Available", "green"],
  OCCUPIED: ["Occupied", "brand"],
  DIRTY: ["Needs cleaning", "blue"],
  BED_STRIPPED: ["Stripped", "teal"],
  MAINTENANCE_REQUIRED: ["Needs repair", "amber"],
  OUT_OF_SERVICE: ["Out of service", "slate"],
};

export async function dashboard() {
  const session = await requirePermission("dashboard.view");
  const has = (code) => sessionHas(session, code);
  const finance = has("billing.invoice.view");
  const people = has("residents.resident.view");
  const [beds, tasks, residents, rent, invoices, activity] = await Promise.all([
    getOccupancyBeds(),
    attention(),
    people && db.resident.groupBy({ by: ["type"], where: { status: "ACTIVE" }, _count: true }),
    finance &&
      db.stay.aggregate({ where: { status: { in: ["ACTIVE", "NOTICE_PERIOD"] } }, _sum: { monthlyRent: true } }),
    finance &&
      db.invoice.aggregate({ where: { status: { in: OPEN_STATUSES } }, _sum: { balance: true }, _count: true }),
    has("users.audit.view") &&
      has("users.user.view") &&
      db.auditLog.findMany({
        where: { organizationId: session.user.organizationId },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { id: true, summary: true, createdAt: true },
      }),
  ]);
  const floors = new Map();
  const counts = {};
  for (const bed of beds) {
    const floor = bed.room.floor;
    if (!floors.has(floor.id)) floors.set(floor.id, { ...floor, beds: [] });
    floors.get(floor.id).beds.push(bed);
    counts[bed.status] = (counts[bed.status] ?? 0) + 1;
  }
  return {
    summary: summarizeBeds(beds),
    ready: beds.filter((b) => b.room.status === "ACTIVE" && b.status === "AVAILABLE" && !b.assignments.length)
      .length,
    floors: [...floors.values()]
      .sort((a, b) => a.level - b.level)
      .map((f) => {
        const totals = summarizeBeds(f.beds);
        return { label: f.name, value: totals.occupiedBeds, capacity: totals.sellableBeds };
      }),
    conditions: Object.entries(conditions)
      .map(([key, [label, tone]]) => ({ label, tone, value: counts[key] ?? 0 }))
      .filter((row) => row.value),
    residents: residents && Object.fromEntries(residents.map((r) => [r.type, r._count])),
    rent: rent && String(rent._sum.monthlyRent ?? 0),
    outstanding: invoices && String(invoices._sum.balance ?? 0),
    openInvoices: invoices && invoices._count,
    rooms: has("rooms.room.view"),
    tasks,
    activity,
  };
}
