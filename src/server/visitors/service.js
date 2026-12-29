import "server-only";
import { z } from "zod";
import { sessionHas } from "@/server/auth";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db";
import { conflict, forbidden, invalid } from "@/server/result";
import { contactPhone } from "@/server/inquiries/rules";

const entry = z.object({
  id: z.uuid(),
  fullName: z.string().trim().min(2).max(100),
  phone: contactPhone,
  residentCode: z.string().trim().min(1).max(80),
  purpose: z.enum(["Family", "Delivery", "Appointment", "Other"]),
  verified: z.literal("on", { error: "Confirm visitor consent and verification." }),
});

function authorize(session, write = false) {
  if (!session?.user?.hostelId || !sessionHas(session, "notices.visitor.view") ||
      (write && !sessionHas(session, "notices.visitor.manage"))) throw forbidden();
  return session.user;
}

export async function openVisits(session, requestedPage) {
  const user = authorize(session);
  const page = z.coerce.number().int().min(1).max(10000).catch(1).parse(requestedPage);
  const rows = await db.sql`
    SELECT v.id, v."fullName", v.purpose, r.code, v."checkInAt" AT TIME ZONE 'UTC' AS entered
    FROM "Visitor" v LEFT JOIN "Resident" r ON r.id = v."residentId"
    WHERE v."hostelId" = ${user.hostelId} AND v."checkOutAt" IS NULL
    ORDER BY v."checkInAt" DESC, v.id LIMIT 26 OFFSET ${(page - 1) * 25}`;
  return { rows: rows.slice(0, 25), more: rows.length > 25, page };
}

export async function checkIn(raw, session) {
  const user = authorize(session, true);
  const input = entry.parse(raw);
  return db.transaction(async tx => {
    const [resident] = await tx.sql`SELECT r.id FROM "Resident" r JOIN "Stay" s ON s."residentId" = r.id
      WHERE r.code = ${input.residentCode} AND s."hostelId" = ${user.hostelId}
        AND s.status IN ('ACTIVE','NOTICE_PERIOD') FOR SHARE OF s`;
    if (!resident) throw invalid("Enter a resident code with a current stay at this hostel.");
    const [visit] = await tx.sql`
      INSERT INTO "Visitor" (id, "hostelId", "residentId", "fullName", phone, purpose, "verifiedAt", "recordedById", "updatedAt")
      VALUES (${input.id}, ${user.hostelId}, ${resident.id}, ${input.fullName}, ${input.phone},
        ${input.purpose}, now(), ${user.id}, now())
      ON CONFLICT DO NOTHING RETURNING id`;
    if (!visit) {
      const [prior] = await tx.sql`SELECT id FROM "Visitor" WHERE id = ${input.id} AND "hostelId" = ${user.hostelId}
        AND "recordedById" = ${user.id} AND phone = ${input.phone} AND "residentId" = ${resident.id}
        AND "fullName" = ${input.fullName} AND purpose = ${input.purpose}`;
      if (prior) return prior;
      throw conflict("Check for an existing open visit or a reused pass before issuing another pass.");
    }
    await recordAudit({ tx, session, action: "CREATE", entity: "Visitor", entityId: visit.id, summary: "Visitor pass issued" });
    return visit;
  });
}

export async function checkOut(raw, session) {
  const user = authorize(session, true);
  const id = z.string().min(1).max(80).parse(raw);
  return db.transaction(async tx => {
    const [visit] = await tx.sql`UPDATE "Visitor" SET "checkOutAt" = clock_timestamp(), "updatedAt" = now(),
      "checkedOutBy" = ${user.id} WHERE id = ${id} AND "hostelId" = ${user.hostelId} AND "checkOutAt" IS NULL RETURNING id`;
    if (!visit) {
      const [previous] = await tx.sql`SELECT id FROM "Visitor" WHERE id = ${id} AND "hostelId" = ${user.hostelId} AND "checkedOutBy" = ${user.id}`;
      if (previous) return previous;
      throw conflict("This pass is no longer open.");
    }
    await recordAudit({ tx, session, action: "UPDATE", entity: "Visitor", entityId: id, summary: "Visitor checked out" });
    return visit;
  });
}
