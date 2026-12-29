import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { config } from "@/server/config";
import { db } from "@/server/db";
import { AppError, ErrorCode } from "@/server/result";

export function clientAddress(headers) {
  const address = headers.get("x-real-ip")?.trim();
  return config.trustProxy && isIP(address) ? address : null;
}

export async function limitAttempts(action, address, limit, seconds = 900) {
  const bucket = createHmac("sha256", config.sessionSecret)
    .update(JSON.stringify([action, address || "shared"])).digest("hex");
  const [row] = await db.sql`
    INSERT INTO hms_rate_limit AS r (bucket, attempts) VALUES (${bucket}, 1)
    ON CONFLICT (bucket) DO UPDATE SET
      attempts = CASE WHEN r.started_at <= now() - make_interval(secs => ${seconds}) THEN 1 ELSE r.attempts + 1 END,
      started_at = CASE WHEN r.started_at <= now() - make_interval(secs => ${seconds}) THEN now() ELSE r.started_at END
    RETURNING attempts
  `;
  if (row.attempts > limit) throw new AppError(ErrorCode.RATE_LIMITED, "Please wait before trying again.");
}
