import { createHash } from "crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { DomainError } from "@/domain/errors";

export const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 32);
export const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";

/** Fixed-window counter in Postgres (works on serverless). Throws RATE_LIMITED once `limit` is exceeded. */
export async function hit(key: string, limit: number, windowSec: number, message = "Too many requests. Please try again later.") {
  const rows: any = await db.execute(sql`
    INSERT INTO rate_limits (key, count, reset_at) VALUES (${key}, 1, now() + make_interval(secs => ${windowSec}::double precision))
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.reset_at < now() THEN 1 ELSE rate_limits.count + 1 END,
      reset_at = CASE WHEN rate_limits.reset_at < now() THEN now() + make_interval(secs => ${windowSec}::double precision) ELSE rate_limits.reset_at END
    RETURNING count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - now()))))::int AS ttl`);
  const r = rows[0];
  if (r.count > limit) throw new DomainError("RATE_LIMITED", message, { retryAfter: r.ttl });
}
