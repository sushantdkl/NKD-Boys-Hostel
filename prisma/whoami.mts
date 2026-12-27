import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client.js";
import { verify as argonVerify } from "@node-rs/argon2";

/* Reports which console accounts exist and which of the known passwords each
   one currently answers to. Development aid only. */
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const CANDIDATES = [process.env.SEED_ADMIN_PASSWORD || "ChangeMe#2083", "NkdHostel2083x"];

const users = await db.user.findMany({ include: { role: true } });

for (const user of users) {
  let match = "unknown (changed to something not in the candidate list)";
  for (const candidate of CANDIDATES) {
    try {
      if (await argonVerify(user.passwordHash, candidate)) {
        match = candidate;
        break;
      }
    } catch {
      /* malformed hash reads as no match */
    }
  }
  console.log(`email    ${user.email}`);
  console.log(`role     ${user.role.name} (${user.role.code})`);
  console.log(`status   ${user.status}`);
  console.log(`password ${match}`);
  console.log(`must change on next sign-in: ${user.mustChangePassword ? "yes" : "no"}`);
  console.log(`last login: ${user.lastLoginAt ? user.lastLoginAt.toISOString() : "never"}`);
  console.log(`locked: ${user.lockedUntil && user.lockedUntil > new Date() ? user.lockedUntil.toISOString() : "no"}`);
}

await db.$disconnect();
