import "server-only";
import { headers } from "next/headers";
import { config } from "@/server/config";
import { db } from "@/server/db";
import { forbidden } from "@/server/result";

// One process and database per hostel. The host is a check, never a database selector.
export async function deploymentScope(host, env = config.deployment) {
  const name = host?.toLowerCase().replace(/:\d+$/, "");
  const expected = env.HMS_HOST?.toLowerCase();
  if (!name || (expected ? name !== expected : !["localhost", "127.0.0.1", "[::1]"].includes(name))) throw forbidden();
  if (env.NODE_ENV === "production" && (!expected || !env.HMS_ORGANIZATION_ID || !env.HMS_HOSTEL_CODE)) throw forbidden();
  const [row] = await db.sql`
    SELECT h.id AS "hostelId", h.name, h.phone, h.code, h."organizationId"
    FROM "Hostel" h JOIN "Organization" o ON h."organizationId" = o.id
    WHERE h."isActive" AND (SELECT count(*) FROM "Hostel") = 1
      AND (SELECT count(*) FROM "Organization") = 1
      AND (SELECT count(*) FROM hms_schema_version WHERE filename IN
        ('010-platform.sql','020-residential.sql','030-finance.sql','040-ledger.sql','050-attendance.sql','060-access.sql',
         '070-resident-identity.sql')) = 7
  `;
  if (!row || (env.HMS_ORGANIZATION_ID && row.organizationId !== env.HMS_ORGANIZATION_ID)
    || (env.HMS_HOSTEL_CODE && row.code !== env.HMS_HOSTEL_CODE)) throw forbidden();
  return row;
}

export async function requestScope() {
  return deploymentScope((await headers()).get("host"));
}
