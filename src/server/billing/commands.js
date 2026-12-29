import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/server/db";
import { conflict, ruleViolation } from "@/server/result";

// Serialize only matching commands. A failed transaction releases the lock and
// rolls back both the money movement and its replay record.
export function financeCommand(operation, input, session, commit) {
  const { id: actor, organizationId: org } = session.user;
  const { idempotencyKey: key, ...payload } = input;
  if (!key) throw ruleViolation("Provide a unique request key before posting.");
  const fingerprint = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  return db.transaction(async tx => {
    await tx.sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([org, operation, key])}, 0))`;
    const [prior] = await tx.sql`SELECT "actorId", fingerprint, result FROM "FinanceCommand"
      WHERE "organizationId" = ${org} AND operation = ${operation} AND key = ${key}`;
    if (prior) {
      if (prior.actorId !== actor || prior.fingerprint !== fingerprint) {
        throw conflict("This request key was already used. Check the original transaction before continuing.");
      }
      return prior.result;
    }
    const result = JSON.stringify(await commit(tx));
    await tx.sql`INSERT INTO "FinanceCommand" ("organizationId", operation, key, "actorId", fingerprint, result)
      VALUES (${org}, ${operation}, ${key}, ${actor}, ${fingerprint}, ${result}::jsonb)`;
    return JSON.parse(result);
  });
}
