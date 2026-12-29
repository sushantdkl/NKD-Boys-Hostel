import "server-only";
import { recordAudit } from "@/server/audit";
import { AppError, ErrorCode, notFound, ruleViolation } from "@/server/result";

/* FR-RES-007 / FR-RES-008. Decides whether an admission is a new person or a
   returning resident. Nothing is merged automatically: staff either readmit a
   matching profile or record why the matches are different people. */

function contacts({ personal }) {
  return [...new Set([personal.phone, personal.alternatePhone].filter(Boolean))].sort();
}

/** Residents sharing a phone, email or identity reference with the applicant. */
export function findMatches(client, input) {
  const { identificationType: type, identificationNumber: number } = input.identification;
  const phones = contacts(input);
  const email = input.personal.email ?? null;
  return client.sql`
    SELECT m.* FROM (
      SELECT r.id, r.code, r."fullName", r.status, right(r.phone, 4) AS "phoneEnding",
        (r.status = 'BLACKLISTED' OR r."blacklistedAt" IS NOT NULL) AS barred,
        EXISTS (SELECT FROM "Stay" s WHERE s."residentId" = r.id
          AND s.status IN ('PENDING', 'ACTIVE', 'NOTICE_PERIOD')) AS "openStay",
        EXISTS (SELECT FROM "Invoice" i WHERE i."residentId" = r.id AND i.balance > 0
          AND i.status IN ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')) AS "hasDues",
        array_remove(ARRAY[
          CASE WHEN r.phone = ANY(${phones}::text[]) OR r."alternatePhone" = ANY(${phones}::text[]) THEN 'PHONE' END,
          CASE WHEN lower(r.email) = ${email}::text THEN 'EMAIL' END,
          CASE WHEN EXISTS (SELECT FROM hms_resident_identity d WHERE d.resident_id = r.id
            AND d.id_type::text = ${type}::text AND d.reference_key = hms_identity_key(${number}::text)) THEN 'IDENTITY' END
        ], NULL) AS reasons
      FROM "Resident" r
    ) m WHERE cardinality(m.reasons) > 0 ORDER BY cardinality(m.reasons) DESC, m.code`;
}

/** Serializes admissions that share a contact or identity reference. */
async function lockIdentity(tx, input) {
  const keys = [...contacts(input), input.personal.email].filter(Boolean).sort();
  for (const key of keys) await tx.sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}::text, 1))`;
  const { identificationType, identificationNumber } = input.identification;
  await tx.sql`SELECT pg_advisory_xact_lock(
    hashtextextended(${identificationType}::text || ':' || hms_identity_key(${identificationNumber}::text), 2))`;
}

/**
 * Applies the operator's decision to the matches found under lock.
 * Returns the profile to readmit, or null, with the pairs to record as distinct.
 */
export async function resolveIdentity(tx, input) {
  await lockIdentity(tx, input);
  const matches = await findMatches(tx, input);
  const { residentId, distinct } = input.resolution ?? {};
  let returning = null;

  if (residentId) {
    const match = matches.find(row => row.id === residentId);
    if (!match) throw notFound("Matching resident");
    if (match.barred) throw ruleViolation("This resident is blocked from readmission.");
    await tx.sql`SELECT id FROM "Resident" WHERE id = ${residentId} FOR UPDATE`;
    const [history] = await tx.sql`
      SELECT bool_or(status IN ('PENDING', 'ACTIVE', 'NOTICE_PERIOD')) AS open,
        coalesce(max("actualCheckoutDate") > ${input.stay.admissionDate.toISOString().slice(0, 10)}::date, false) AS early
      FROM "Stay" WHERE "residentId" = ${residentId}`;
    if (history.open) throw ruleViolation("This resident already has an open stay. Check them out first.");
    if (history.early) throw ruleViolation("The admission date cannot be before the previous checkout.");
    returning = await tx.resident.findUnique({ where: { id: residentId } });
  }

  const reviewed = returning ? await tx.sql`
    SELECT CASE WHEN resident_id = ${residentId} THEN other_id ELSE resident_id END AS id
    FROM hms_duplicate_review WHERE ${residentId} IN (resident_id, other_id)` : [];
  const settled = new Set([residentId, ...reviewed.map(row => row.id)]);
  const others = matches.filter(row => !settled.has(row.id));
  if (others.some(row => !distinct?.residentIds.includes(row.id))) {
    throw new AppError(ErrorCode.DUPLICATE_REVIEW,
      "An existing resident has the same phone, email or identity document. Review the match before admitting.");
  }
  return { returning, distinct: others };
}

/** Keeps the reference even when no scan is attached, and any review decision. */
export async function recordIdentity(tx, session, input, resident, distinct) {
  const { identificationType, identificationNumber } = input.identification;
  await tx.sql`INSERT INTO hms_resident_identity (resident_id, id_type, reference, recorded_by)
    VALUES (${resident.id}, ${identificationType}, ${identificationNumber}, ${session.user.id}) ON CONFLICT DO NOTHING`;
  for (const match of distinct) {
    await tx.sql`INSERT INTO hms_duplicate_review (resident_id, other_id, matched_on, reason, actor_id)
      VALUES (${resident.id}, ${match.id}, ${match.reasons}, ${input.resolution.distinct.reason}, ${session.user.id})`;
    await recordAudit({ tx, session, action: "UPDATE", entity: "Resident", entityId: resident.id,
      summary: `Confirmed ${resident.code} and ${match.code} are different people`,
      metadata: { otherId: match.id, matchedOn: match.reasons, reason: input.resolution.distinct.reason } });
  }
}

/** Reopens an existing profile. Legal identity is kept; contact details are refreshed. */
export async function reopenProfile(tx, session, existing, personal) {
  const kept = {};
  for (const key of ["dateOfBirth", "bloodGroup", "nationality"]) kept[key] = existing[key] ?? personal[key] ?? null;
  const fresh = {};
  for (const key of ["phone", "alternatePhone", "email", "emergencyContactName", "emergencyContactPhone",
    "emergencyContactRelation", "institutionName", "institutionCourse", "institutionYear", "institutionPhone", "notes"]) {
    fresh[key] = personal[key] ?? existing[key];
  }
  const data = { ...kept, ...fresh, photoId: personal.photoFileId ?? existing.photoId, type: personal.type, status: "ACTIVE" };
  const resident = await tx.resident.update({ where: { id: existing.id }, data });
  await recordAudit({ tx, session, action: "UPDATE", entity: "Resident", entityId: existing.id,
    summary: `Reopened ${existing.code} for readmission`,
    // Field names only. The values are personal data and stay on the profile.
    metadata: { previousStatus: existing.status, changed: Object.keys(data).filter(key => String(data[key]) !== String(existing[key])) } });
  return resident;
}

const ADDRESS_FIELDS = ["district", "municipality", "ward", "tole", "houseNumber", "landmark", "postalCode"];

/** Creates an address, or replaces a stored one when real details were entered. */
export async function saveAddress(tx, owner, kind, address) {
  const existing = await tx.residentAddress.findFirst({ where: { ...owner, kind } });
  if (!existing) return tx.residentAddress.create({ data: { ...owner, kind, ...address } });
  if (!ADDRESS_FIELDS.some(key => address[key])) return existing;
  const data = { country: address.country, province: address.province ?? null };
  for (const key of ADDRESS_FIELDS) data[key] = address[key] ?? null;
  return tx.residentAddress.update({ where: { id: existing.id }, data });
}

/** Makes this the primary guardian. Earlier guardians stay on the profile. */
export async function savePrimaryGuardian(tx, residentId, guardian) {
  const { address, ...details } = guardian;
  const known = (await tx.guardian.findMany({ where: { residentId, phone: guardian.phone } }))
    .find(row => row.fullName.trim().toLowerCase() === guardian.fullName.toLowerCase());
  await tx.guardian.updateMany({ where: { residentId, isPrimary: true }, data: { isPrimary: false } });
  const row = known
    ? await tx.guardian.update({ where: { id: known.id }, data: { ...details, isPrimary: true } })
    : await tx.guardian.create({ data: { ...details, residentId, isPrimary: true } });
  if (address) await saveAddress(tx, { guardianId: row.id }, "GUARDIAN", address);
}
