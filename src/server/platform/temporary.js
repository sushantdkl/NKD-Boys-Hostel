import "server-only";
import { createHash } from "node:crypto";
import { unauthenticated } from "@/server/result";

// The administrator gives the user a temporary passphrase. Argon2 verifies it
// before this single-use grant is claimed in the session creation transaction.
function reference(passwordHash) {
  return createHash("sha256").update(passwordHash).digest("hex");
}

// A grant issued ahead of a scheduled access start stays valid for one hour
// after that start, so the holder can actually use it.
export async function issueTemporaryGrant(tx, userId, passwordHash) {
  await tx.rows`UPDATE "PasswordResetToken" SET "usedAt" = now() WHERE "userId" = ${userId} AND "usedAt" IS NULL`;
  await tx.rows`
    INSERT INTO "PasswordResetToken" (id, "userId", "tokenHash", "issuedByAdmin", "expiresAt")
    SELECT gen_random_uuid()::text, id, ${reference(passwordHash)}, true,
      (GREATEST(now(), COALESCE("accessStartsAt", now())) AT TIME ZONE 'UTC') + interval '1 hour'
    FROM "User" WHERE id = ${userId}`;
}

export async function claimTemporaryGrant(tx, user) {
  const key = reference(user.passwordHash);
  const [grant] = await tx.sql`
    UPDATE "PasswordResetToken" SET "usedAt" = now() WHERE "userId" = ${user.id}
      AND "tokenHash" = ${key} AND "usedAt" IS NULL AND "expiresAt" > now() RETURNING id`;
  if (!grant) throw unauthenticated("Incorrect email or password.");
}
