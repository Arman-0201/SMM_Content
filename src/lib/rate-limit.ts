import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { createHmac } from "node:crypto";
import { db, schema } from "@/db";
import { appSecret } from "./env";

/** Atomic fixed-window counter in Postgres, so limits hold across serverless instances. */
export async function hit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const r = schema.rateLimits;
  const reset = sql`now() + make_interval(secs => ${windowSec})`;
  const [row] = await db.insert(r).values({ key, resetAt: reset as unknown as Date })
    .onConflictDoUpdate({ target: r.key, set: {
      count: sql`case when ${r.resetAt} < now() then 1 else ${r.count} + 1 end`,
      resetAt: sql`case when ${r.resetAt} < now() then ${reset} else ${r.resetAt} end`,
    } }).returning({ count: r.count });
  return row.count <= limit;
}

/** IPs are personal data: only a keyed hash is stored. */
export async function clientKey() {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  return createHmac("sha256", appSecret()).update(ip).digest("hex").slice(0, 24);
}