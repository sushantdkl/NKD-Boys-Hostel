import "dotenv/config";
import { issueTemporaryGrant } from "../src/server/platform/temporary.js";
import { db } from "../src/server/db/index.js";
import { hash as argonHash } from "@node-rs/argon2";

const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!email || !password || process.env.NODE_ENV === "production") {
  throw new Error("Local recovery requires SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD.");
}

try {
  const passwordHash = await argonHash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  const revoked = await db.transaction(async tx => {
    const [account] = await tx.rows`SELECT u.id, u.status, u."organizationId", r.code FROM "User" u
      JOIN "Role" r ON r.id = u."roleId" WHERE u.email = ${email} FOR UPDATE OF u`;
    if (account?.code !== "SUPER_ADMIN" || account.status !== "ACTIVE") throw new Error("Expected an active hostel administrator.");
    await tx.rows`UPDATE "User" SET "passwordHash" = ${passwordHash}, "failedLoginCount" = 0, "lockedUntil" = NULL,
      "mustChangePassword" = true, "passwordChangedAt" = now(), "updatedAt" = now() WHERE id = ${account.id}`;
    await issueTemporaryGrant(tx, account.id, passwordHash);
    await tx.rows`INSERT INTO "AuditLog" (id, action, "organizationId", entity, "entityId", summary)
      VALUES (gen_random_uuid()::text, 'PASSWORD_RESET', ${account.organizationId}, 'User', ${account.id}, 'Local administrator recovery')`;
    return tx.rows`UPDATE "Session" SET "revokedAt" = now(), "revokedReason" = 'Admin password reset'
      WHERE "userId" = ${account.id} AND "revokedAt" IS NULL RETURNING id`;
  });
  console.log(`Revoked ${revoked.length} sessions. Use the temporary password once within one hour.`);
} finally {
  await db.close();
}
