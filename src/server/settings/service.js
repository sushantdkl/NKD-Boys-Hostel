import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { sessionHas } from "@/server/auth";
import { forbidden, invalid, notFound, ruleViolation } from "@/server/result";
import { isTimeZone, settingProblem, toCsv } from "./rules.js";

const DEFAULT_TIME_ZONE = "Asia/Kathmandu"; // SRS FR-CFG-002 default
const HISTORY_LIMIT = 200;

function authorize(session, code) {
  if (!session?.user?.organizationId || !sessionHas(session, code)) throw forbidden();
  return session.user.organizationId;
}

/** The hostel's configured time zone. */
export async function hostelTimeZone(organizationId) {
  const [row] = await db.rows`SELECT value FROM "Setting" WHERE "organizationId" = ${organizationId} AND key = 'org.timezone'`;
  return isTimeZone(row?.value) ? row.value : DEFAULT_TIME_ZONE;
}

export async function listSettings() {
  return db.rows`SELECT key, value, "valueType", category, label, description FROM "Setting"
    WHERE NOT "isSecret" ORDER BY category, key`;
}

export async function updateSettings(input, session) {
  const organizationId = authorize(session, "settings.setting.manage");
  const reference = input.approvalReference || null;
  return db.transaction(async (tx) => {
    await tx.rows`SELECT set_config('hms.approval_reference', ${reference ?? ""}, true)`;
    const changed = [];
    /* Fixed lock order prevents deadlocks between overlapping batches. */
    for (const { key, value } of [...input.settings].sort((a, b) => a.key.localeCompare(b.key))) {
      const [existing] = await tx.rows`SELECT id, value, "valueType", "isSecret", label FROM "Setting"
        WHERE "organizationId" = ${organizationId} AND key = ${key} FOR UPDATE`;
      if (!existing) throw notFound(`Setting ${key}`);
      if (existing.isSecret) throw ruleViolation(`${key} cannot be edited from the console.`);
      if (existing.value === value) continue;
      const problem = key === "org.timezone" && !isTimeZone(value) ? "must be a valid time zone" : settingProblem(existing.valueType, value);
      if (problem) throw invalid(`${existing.label ?? key} ${problem}.`, { [key]: [`${key} ${problem}.`] });
      await tx.rows`UPDATE "Setting" SET value = ${value}, "updatedById" = ${session.user.id}, "updatedAt" = now()
        WHERE id = ${existing.id}`;
      changed.push({ key, from: existing.value, to: value });
    }
    if (changed.length > 0) {
      await recordAudit({ tx, session, action: "SETTINGS_CHANGE", entity: "Setting",
        summary: `Changed ${changed.length} setting${changed.length === 1 ? "" : "s"}: ${changed.map(c => c.key).join(", ")}`,
        metadata: { changed, approvalReference: reference } });
    }
    return { changed: changed.length };
  });
}

export async function settingsHistory(session, limit = HISTORY_LIMIT) {
  const organizationId = authorize(session, "settings.setting.view");
  return db.rows`
    SELECT v.version::text AS version, s.key, COALESCE(s.label, s.key) AS label, v.old_value AS "oldValue",
      v.new_value AS "newValue", v.effective_at AS "effectiveAt", COALESCE(u."fullName", 'System') AS actor,
      v.approval_reference AS "approvalReference"
    FROM hms_setting_version v JOIN "Setting" s ON s.id = v.setting_id LEFT JOIN "User" u ON u.id = v.actor_id
    WHERE s."organizationId" = ${organizationId} AND NOT s."isSecret"
    ORDER BY v.effective_at DESC, v.version DESC LIMIT ${limit}`;
}

/** Configuration in force at an instant. Settings with no record yet have a null value. */
export async function settingsAsOf(instant, session) {
  const organizationId = authorize(session, "settings.setting.view");
  const at = z.coerce.date().parse(instant);
  return db.rows`
    SELECT s.key, COALESCE(s.label, s.key) AS label, v.new_value AS value, v.version::text AS version,
      v.effective_at AS "effectiveAt", v.approval_reference AS "approvalReference",
      CASE WHEN v.version IS NULL THEN NULL ELSE COALESCE(u."fullName", 'System') END AS actor
    FROM "Setting" s
    LEFT JOIN LATERAL (SELECT * FROM hms_setting_version h WHERE h.setting_id = s.id AND h.effective_at <= ${at}
      ORDER BY h.effective_at DESC, h.version DESC LIMIT 1) v ON true
    LEFT JOIN "User" u ON u.id = v.actor_id
    WHERE s."organizationId" = ${organizationId} AND NOT s."isSecret"
    ORDER BY s.category, s.key`;
}

/** Converts a wall-clock "YYYY-MM-DDTHH:mm" in the hostel zone to an instant. */
export async function hostelInstant(local, organizationId) {
  const value = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a date and time.").parse(local);
  if (settingProblem("DATE", value.slice(0, 10)) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.slice(11))) {
    throw invalid("Enter a valid date and time.");
  }
  const zone = await hostelTimeZone(organizationId);
  const [{ at }] = await db.rows`SELECT ${value}::timestamp AT TIME ZONE ${zone} AS at`;
  return at;
}

/** A lookup minute is inclusive, so changes made during that minute count. */
export async function lookupInstant(local, organizationId) {
  return new Date((await hostelInstant(local, organizationId)).getTime() + 59999);
}

export async function exportSettings(session, local) {
  authorize(session, "users.audit.view");
  const organizationId = authorize(session, "settings.setting.view");
  let csv, count, asOf = null;
  if (local) {
    asOf = await lookupInstant(local, organizationId);
    const rows = await settingsAsOf(asOf, session);
    count = rows.length;
    csv = toCsv(["as_of_utc", "key", "label", "value", "version", "effective_at_utc", "actor", "approval_reference"],
      rows.map(r => [asOf, r.key, r.label, r.value ?? "", r.version, r.effectiveAt, r.actor, r.approvalReference]));
  } else {
    const rows = await settingsHistory(session, 10000);
    count = rows.length;
    csv = toCsv(["version", "key", "label", "old_value", "new_value", "effective_at_utc", "actor", "approval_reference"],
      rows.map(r => [r.version, r.key, r.label, r.oldValue, r.newValue, r.effectiveAt, r.actor, r.approvalReference]));
  }
  await recordAudit({ session, action: "EXPORT", entity: "Setting",
    summary: `Exported ${count} configuration record(s)`, metadata: { rows: count, asOf } });
  return csv;
}
