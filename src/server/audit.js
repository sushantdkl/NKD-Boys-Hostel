import "server-only";
import { clientAddress } from "./platform/rate-limit.js";
import { headers } from "next/headers";
import { db } from "@/server/db";

/* ==========================================================================
   AUDIT TRAIL

   The AuditLog table has a database trigger rejecting UPDATE and DELETE, so
   this module only ever inserts. Anything that changes money, occupancy,
   identity or configuration must record here.

   `recordAudit` takes an optional `tx`: pass the transaction client so the
   audit row commits or rolls back with the change it describes. An audit entry
   for a payment that never happened is worse than none at all.
   ========================================================================== */

/** Fields worth diffing on UPDATE. Everything else is noise in the trail. */
function diff(before, after) {
  if (!before || !after) return undefined;
  const changes = {};
  for (const key of Object.keys(after)) {
    if (key === "updatedAt" || /password|secret|token|identificationNumber|medical/i.test(key)) continue;
    const from = before[key];
    const to = after[key];
    if (String(from) !== String(to)) changes[key] = { from: serialise(from), to: serialise(to) };
  }
  return Object.keys(changes).length ? changes : undefined;
}

/* Decimal and Date do not survive JSON.stringify usefully. */
function serialise(value) {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && typeof value.toFixed === "function") return value.toString();
  if (typeof value === "object") return JSON.parse(JSON.stringify(value));
  return value;
}

async function requestMeta() {
  try {
    const headerList = await headers();
    return {
      ipAddress: clientAddress(headerList),
      userAgent: headerList.get("user-agent")?.slice(0, 500) || null,
    };
  } catch {
    /* Called outside a request (seed script, cron) - no request context. */
    return { ipAddress: null, userAgent: null };
  }
}

/**
 * @param {object} params
 * @param {object} [params.tx]      PostgreSQL transaction client; defaults to `db`
 * @param {object} params.session   from getSession(); supplies actor + org
 * @param {string} params.action    an AuditAction enum value
 * @param {string} params.summary   human-readable, shown in the trail
 * @param {string} [params.entity]  model name, e.g. "Invoice"
 * @param {string} [params.entityId]
 * @param {object} [params.before]  pre-change snapshot, for UPDATE
 * @param {object} [params.after]   post-change snapshot, for UPDATE
 * @param {object} [params.metadata] anything else worth keeping
 */
export async function recordAudit({
  tx,
  session,
  action,
  summary,
  entity,
  entityId,
  before,
  after,
  metadata,
  organizationId,
}) {
  const client = tx ?? db;
  const { ipAddress, userAgent } = await requestMeta();

  const orgId = organizationId ?? session?.user?.organizationId;
  if (!orgId) {
    throw new Error("Audit event requires an organization");
  }

  const changes = diff(before, after);
  const meta = { ...serialise(metadata), hostelId: session?.user?.hostelId ?? metadata?.hostelId, requestId: metadata?.requestId ?? crypto.randomUUID() };
  await client.rows`
    INSERT INTO "AuditLog" (id, "organizationId", "userId", action, entity, "entityId", summary, changes, metadata, "ipAddress", "userAgent")
    VALUES (gen_random_uuid()::text, ${orgId}, ${session?.user?.id ?? null}, ${action}, ${entity ?? null}, ${entityId ?? null},
      ${summary}, ${changes ? JSON.stringify(changes) : null}::jsonb, ${JSON.stringify(meta)}::jsonb, ${ipAddress}, ${userAgent})`;
}
