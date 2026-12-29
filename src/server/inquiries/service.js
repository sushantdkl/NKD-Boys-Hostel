import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { sessionHas } from "@/server/auth";
import { conflict, forbidden, notFound, ruleViolation } from "@/server/result";
import { changeSchema, inquirySchema, transitions, statuses } from "./rules.js";

function scope(session) {
  if (!session?.user?.hostelId || !session.user.organizationId ||
      !sessionHas(session, "residents.resident.view") || !sessionHas(session, "residents.resident.create")) {
    throw forbidden();
  }
  return session.user;
}

function fingerprint(input) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

async function replay(tx, user, input) {
  await tx.sql`SELECT pg_advisory_xact_lock(hashtextextended(${input.requestId}, 0))`;
  const [existing] = await tx.sql`
    SELECT e."inquiryId" AS id, e.status, e.version, e.fingerprint
    FROM "InquiryEvent" e JOIN "Inquiry" i ON i.id = e."inquiryId"
    WHERE e."requestId" = ${input.requestId} AND i."hostelId" = ${user.hostelId}
      AND i."organizationId" = ${user.organizationId} AND e."actorId" IS NOT DISTINCT FROM ${user.id ?? null}`;
  if (!existing) return null;
  const { fingerprint: original, ...result } = existing;
  if (original !== fingerprint(input)) throw conflict("This request ID was already used for different details.");
  return result;
}

async function event(tx, session, input, row) {
  const { id, version, status, ownerId, organizationId, hostelId, residentId } = row;
  await tx.sql`
    INSERT INTO "InquiryEvent" ("inquiryId", version, "requestId", fingerprint, "actorId", "ownerId", status, notes)
    VALUES (${id}, ${version}, ${input.requestId}, ${fingerprint(input)}, ${session?.user.id ?? null},
      ${ownerId}, ${status}, ${input.notes})`;
  await recordAudit({ tx, session, organizationId, entity: "Inquiry", entityId: id,
    action: version === 1 ? "CREATE" : "UPDATE", summary: "Inquiry " + status.toLowerCase(),
    metadata: { hostelId, requestId: input.requestId, version, ownerId, residentId, status } });
  return { id, status, version };
}

async function checkOwner(tx, user, id) {
  const owner = await tx.user.findFirst({
    where: { id, organizationId: user.organizationId, status: "ACTIVE" }, select: { id: true },
  });
  if (!owner) throw notFound("Active owner");
}

async function create(input, user, session) {
  if (!user.hostelId || !user.organizationId || input.hostelId !== user.hostelId) throw forbidden();
  return db.transaction(async tx => {
    const previous = await replay(tx, user, input);
    if (previous) return previous;
    const { hostelId, roomTypeId, fullName, phone, expectedStart, source, ownerId } = input;
    const hostel = await tx.hostel.findFirst({
      where: { id: hostelId, organizationId: user.organizationId, isActive: true }, select: { id: true },
    });
    if (!hostel) throw notFound("Hostel");
    if (roomTypeId && !await tx.roomType.findFirst({
      where: { id: roomTypeId, hostelId, isActive: true }, select: { id: true },
    })) throw notFound("Room category");
    if (ownerId) await checkOwner(tx, user, ownerId);
    const [row] = await tx.sql`
      INSERT INTO "Inquiry" ("organizationId", "hostelId", "roomTypeId", "ownerId", "fullName", phone, "expectedStart", source)
      VALUES (${user.organizationId}, ${hostelId}, ${roomTypeId ?? null}, ${ownerId ?? null}, ${fullName},
        ${phone}, ${expectedStart ?? null}, ${source})
      ON CONFLICT DO NOTHING RETURNING *`;
    if (!row) {
      if (session) throw conflict("An open inquiry already exists for this name and phone. Review the existing record.");
      // Website callers always show the same acknowledgement, including for repeats.
      return null;
    }
    return event(tx, session, input, row);
  });
}

export function createInquiry(raw, session) {
  const user = scope(session);
  return create(inquirySchema.parse({ ...raw, ownerId: raw.ownerId ?? user.id }), user, session);
}

export function createPublicInquiry(raw, { organizationId, hostelId }) {
  const input = inquirySchema.parse({ ...raw, ownerId: undefined, source: "Website", hostelId });
  return create(input, { organizationId, hostelId }, null);
}

async function lockInquiry(tx, id, version, user) {
  const [row] = await tx.sql`SELECT * FROM "Inquiry" WHERE id = ${id}
    AND "hostelId" = ${user.hostelId} AND "organizationId" = ${user.organizationId} FOR UPDATE`;
  if (!row) throw notFound("Inquiry");
  if (row.version !== version) throw conflict("This inquiry has changed. Reload before continuing.");
  return row;
}

async function update(tx, session, input, row, residentId = null) {
  const allowed = transitions[row.status];
  if (!allowed || (row.status !== input.status && !allowed.includes(input.status))) {
    throw ruleViolation("That inquiry status change is unavailable.");
  }
  if (input.status === row.status && input.ownerId === row.ownerId && !input.notes) {
    throw ruleViolation("Change the owner or status, or add a follow-up note.");
  }
  const [saved] = await tx.sql`UPDATE "Inquiry" SET status = ${input.status}, "ownerId" = ${input.ownerId},
    "residentId" = ${residentId}, version = version + 1, "updatedAt" = CURRENT_TIMESTAMP
    WHERE id = ${row.id} RETURNING *`;
  return event(tx, session, input, saved);
}

export async function changeInquiry(raw, session) {
  const user = scope(session);
  const input = changeSchema.parse(raw);
  return db.transaction(async tx => {
    const previous = await replay(tx, user, input);
    if (previous) return previous;
    const row = await lockInquiry(tx, input.id, input.version, user);
    await checkOwner(tx, user, input.ownerId);
    let residentId = null;
    if (input.status === "CONVERTED") {
      if (!input.residentCode) throw ruleViolation("Confirm the resident code to link this inquiry.");
      const resident = await tx.resident.findFirst({
        where: { code: input.residentCode, phone: row.phone }, select: { id: true },
      });
      if (!resident) throw notFound("Resident matching this phone and code");
      residentId = resident.id;
    }
    return update(tx, session, input, row, residentId);
  });
}

// Executed inside the admission transaction. Roll back all charges and assignments on conflict.
export async function convertAdmission(tx, session, inquiry, resident, hostelId) {
  const user = scope(session);
  const row = await lockInquiry(tx, inquiry.id, inquiry.version, user);
  if (row.phone !== resident.phone || row.hostelId !== hostelId) throw conflict("Inquiry contact or hostel does not match.");
  await update(tx, session, { ...inquiry, ownerId: user.id, status: "CONVERTED", notes: "" }, row, resident.id);
}

export async function inquiryQueue(session, filter = {}) {
  const user = scope(session);
  const page = Math.min(10000, Math.max(1, Number.parseInt(filter.page, 10) || 1));
  const status = statuses.includes(filter.status) ? filter.status : null;
  const name = typeof filter.name === "string" ? filter.name.trim().slice(0, 120).toLowerCase() : "";
  const rows = await db.sql`
    SELECT i.id, i."fullName", i.phone, i."hostelId", i."ownerId", i.source, i.status, i.version,
      i."expectedStart"::text, i."consentedAt"::text, u."fullName" AS owner, r.name AS category, s.code,
      (SELECT json_agg(h ORDER BY h.version DESC) FROM (
        SELECT e.version, e.status, e.notes, e."createdAt"::text, a."fullName" AS actor, o."fullName" AS owner
        FROM "InquiryEvent" e LEFT JOIN "User" a ON a.id = e."actorId" LEFT JOIN "User" o ON o.id = e."ownerId"
        WHERE e."inquiryId" = i.id ORDER BY e.version DESC LIMIT 30
      ) h) AS history
    FROM "Inquiry" i LEFT JOIN "User" u ON u.id = i."ownerId"
    LEFT JOIN "RoomType" r ON r.id = i."roomTypeId" LEFT JOIN "Resident" s ON s.id = i."residentId"
    WHERE i."hostelId" = ${user.hostelId} AND i."organizationId" = ${user.organizationId}
      AND (${status}::text IS NULL OR i.status = ${status})
      AND (strpos(lower(i."fullName"), ${name}) > 0 OR strpos(i.phone, ${name}) > 0)
    ORDER BY i."updatedAt" DESC, i.id LIMIT 21 OFFSET ${(page - 1) * 20}`;
  return { rows: rows.slice(0, 20), page, more: rows.length > 20 };
}
