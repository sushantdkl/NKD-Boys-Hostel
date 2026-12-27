import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";
import { hash as argonHash } from "@node-rs/argon2";

/* ==========================================================================
   RESET THE SUPER ADMIN

   Restores the seeded password, clears any lockout, and re-arms the forced
   password change. For recovering access on a development machine, or handing
   a fresh install back to its operator.

   Run with: npm run db:reset-admin
   ========================================================================== */

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const email = (process.env.SEED_ADMIN_EMAIL || "admin@nkdboyshostel.com.np").toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD || "ChangeMe#2083";

const passwordHash = await argonHash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });

const user = await db.user.update({
  where: { email },
  data: {
    passwordHash,
    status: "ACTIVE",
    failedLoginCount: 0,
    lockedUntil: null,
    mustChangePassword: true,
    passwordChangedAt: new Date(),
  },
});

/* Any session opened under the old password is no longer trustworthy. */
const revoked = await db.session.updateMany({
  where: { userId: user.id, revokedAt: null },
  data: { revokedAt: new Date(), revokedReason: "Admin password reset" },
});

console.log(`Reset ${user.email} to the seeded password.`);
console.log(`Revoked ${revoked.count} active session(s).`);
console.log("A new password must be set on the next sign-in.");

await db.$disconnect();
