import "server-only";

/* Every environment setting the app reads. Values come from .env, described in
   .env.example. Read on use, so a public-page build needs no database. */
const read = name => process.env[name]?.trim() || undefined;

export const config = {
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get databaseUrl() {
    const value = read("DATABASE_URL");
    if (!value) throw new Error("Set DATABASE_URL in .env to use the admin console.");
    return value;
  },
  get sessionSecret() {
    const value = read("SESSION_SECRET");
    if (!value || value.length < 32) throw new Error("Set SESSION_SECRET in .env to at least 32 characters.");
    return value;
  },
  get sessionHours() {
    return Number(process.env.SESSION_TTL_HOURS ?? 12);
  },
  /* An approved label only. Never estimate a Bikram Sambat boundary. */
  get numberScope() {
    const value = read("HMS_NUMBER_SCOPE");
    if (!value || !/^[A-Za-z0-9-]{1,24}$/.test(value)) {
      throw new Error("Configure HMS_NUMBER_SCOPE before allocating document numbers.");
    }
    return value;
  },
  get trustProxy() {
    return process.env.TRUST_PROXY === "true";
  },
  get storage() {
    const mb = Number(process.env.STORAGE_MAX_UPLOAD_MB ?? 15);
    return {
      provider: process.env.STORAGE_PROVIDER === "S3" ? "S3" : "LOCAL",
      directory: read("STORAGE_LOCAL_DIR") ?? "./storage",
      maxBytes: (Number.isFinite(mb) && mb > 0 ? mb : 15) * 1024 * 1024,
    };
  },
  get deployment() {
    const { NODE_ENV, HMS_HOST, HMS_ORGANIZATION_ID, HMS_HOSTEL_CODE } = process.env;
    return { NODE_ENV, HMS_HOST, HMS_ORGANIZATION_ID, HMS_HOSTEL_CODE };
  },
};
