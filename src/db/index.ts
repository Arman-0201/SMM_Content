import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { mkdirSync } from "node:fs";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const store = globalThis as unknown as { __db?: Db };

function connect(): Db {
  const url = process.env.DATABASE_URL;
  if (url) {
    // Both are needed for transaction poolers: no named statements, and one query at a time
    // per connection (Supabase's pooler hangs when several are pipelined).
    return drizzlePg(postgres(url, { prepare: false, max_pipeline: 1, max: 5, idle_timeout: 20 }), { schema });
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not configured");
  const dir = process.env.PGLITE_DIR ?? ".data/pg";
  if (dir !== "memory") mkdirSync(dir, { recursive: true });
  // Same SQL dialect; only the driver differs, so the Postgres type is safe to share.
  return drizzleLite(dir === "memory" ? new PGlite() : new PGlite(dir), { schema }) as unknown as Db;
}

export const getDb = (): Db => (store.__db ??= connect());

/** Lazy so that importing a module never opens a connection (e.g. during `next build`). */
export const db: Db = new Proxy({} as Db, {
  get(_, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real) as unknown;
    return typeof value === "function" ? value.bind(real) : value;
  },
});
export { schema };