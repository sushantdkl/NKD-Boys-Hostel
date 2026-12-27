import "dotenv/config";
import { defineConfig } from "prisma/config";
import { PrismaPg } from "@prisma/adapter-pg";

/* Prisma 7 moved the connection URL out of schema.prisma. `datasource.url` is
   what the migrate engine shells out with; `adapter` is what the runtime client
   uses. Both read the same DATABASE_URL so they can never drift. */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL as string },
  adapter: async () => new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
