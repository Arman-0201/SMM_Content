import "server-only";
import { createHash } from "node:crypto";
import { revalidateTag, unstable_cache } from "next/cache";

const DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const revive = (_: string, v: unknown) => (typeof v === "string" && DATE.test(v) ? new Date(v) : v);

/** The cache outlives a restart, so entries are tied to the database they came from. */
const source = createHash("sha256").update(process.env.DATABASE_URL || process.env.PGLITE_DIR || "").digest("hex").slice(0, 12);

/** Data cache for public reads. Dates survive the JSON round trip. Every admin write calls bustCache(). */
export function cached<A extends string[], T>(name: string, fn: (...args: A) => Promise<T>): (...args: A) => Promise<T> {
  if (process.env.VITEST) return fn;
  const inner = unstable_cache(async (...args: A) => JSON.stringify(await fn(...args)), [name, source], { tags: ["content"], revalidate: 60 });
  return async (...args) => JSON.parse(await inner(...args), revive) as T;
}
export const bustCache = () => { if (!process.env.VITEST) revalidateTag("content", { expire: 0 }); };