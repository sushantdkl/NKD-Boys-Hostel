import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

/* ==========================================================================
   PRISMA CLIENT

   Prisma 7 runs on a driver adapter rather than the old Rust engine, so the
   connection string is handed to node-postgres here and to the migrate engine
   in prisma.config.ts - both from DATABASE_URL.

   The instance is cached on globalThis in EVERY environment, not just
   development. In development that is because Next re-evaluates modules on each
   HMR pass; in production it is because Next splits server code into several
   chunks, and a module-level client would give each chunk its own connection
   pool. A cold pool's first interactive transaction can exceed Prisma's default
   2s `maxWait` while it opens its first connection, which is exactly how
   sign-out failed with P2028 before this was shared.
   ========================================================================== */

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  }

  const adapter = new PrismaPg({
    connectionString,
    /* Sized for a single hostel console: comfortably more headroom than the
       handful of concurrent operators, well under Postgres' default 100. */
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    transactionOptions: {
      /* Waiting for a free connection. Generous enough to absorb a cold pool
         opening its first connection. */
      maxWait: 10_000,
      /* How long a transaction body may run before it is rolled back. Admission
         and checkout do a dozen writes; ten seconds is ample and still bounds a
         stuck transaction from holding locks indefinitely. */
      timeout: 15_000,
    },
  });
}

const globalForPrisma = globalThis;

export const db = globalForPrisma.__nkdPrisma ?? createClient();

globalForPrisma.__nkdPrisma = db;

export default db;
