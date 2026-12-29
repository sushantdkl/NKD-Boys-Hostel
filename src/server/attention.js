import "server-only";
import { cache } from "react";
import { db } from "@/server/db";
import { getSession, sessionHas } from "./auth";
import { OPEN_STATUSES } from "./billing/invoices";

// Only aggregate counts cross the shell boundary. React shares this work
// between the shell and dashboard within one request.
export const attention = cache(async () => {
  const session = await getSession();
  if (!session || session.user.mustChangePassword) return [];
  const has = (permission) => sessionHas(session, permission);
  const day = new Date(new Date().toISOString().slice(0, 10));
  const checks = [
    has("billing.invoice.view") && {
      title: "Overdue invoices",
      href: "/admin/billing?tab=pending",
      count: db.invoice.count({
        where: { status: { in: OPEN_STATUSES }, balance: { gt: 0 }, dueDate: { lt: day } },
      }),
    },
    has("housekeeping.task.view") && {
      title: "Housekeeping due today",
      href: "/admin/housekeeping?tab=tasks",
      count: db.housekeepingTask.count({
        where: {
          scheduledFor: { gte: day, lt: new Date(day.getTime() + 86400000) },
          status: { in: ["PENDING", "ASSIGNED", "IN_PROGRESS"] },
        },
      }),
    },
    has("housekeeping.task.view") &&
      has("maintenance.request.view") && {
        title: "Open maintenance requests",
        href: "/admin/housekeeping?tab=maintenance",
        count: db.maintenanceRequest.count({
          where: { status: { in: ["REQUESTED", "SCHEDULED", "IN_PROGRESS", "ON_HOLD"] } },
        }),
      },
    has("residents.resident.view") &&
      has("residents.document.view") && {
        title: "Documents awaiting review",
        href: "/admin/residents?tab=kyc",
        count: db.residentDocument.count({ where: { verificationStatus: "PENDING" } }),
      },
  ].filter(Boolean);
  return Promise.all(checks.map(async ({ title, href, count }) => ({ title, href, count: await count })));
});
