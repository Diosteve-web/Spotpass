import { prisma } from "@/lib/prisma";

type RateLimitRow = { count: number; resetAt: Date };

/** A persistent fixed-window limiter shared by serverless instances. */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMs);
  const rows = await prisma.$queryRaw<RateLimitRow[]>`
    INSERT INTO "ApiRateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "ApiRateLimit"."resetAt" <= ${now} THEN 1
        ELSE "ApiRateLimit"."count" + 1
      END,
      "resetAt" = CASE
        WHEN "ApiRateLimit"."resetAt" <= ${now} THEN ${resetAt}
        ELSE "ApiRateLimit"."resetAt"
      END
    RETURNING "count", "resetAt"
  `;

  const row = rows[0];
  if (!row) throw new Error("Rate limit update did not return a row.");

  return {
    allowed: row.count <= limit,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000),
    ),
  };
}
