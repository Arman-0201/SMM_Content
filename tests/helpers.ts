import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { db, getDb, schema as s } from "@/db";
import { seed } from "@/db/seed";
import { hashPassword } from "@/lib/password";
import { createSession } from "@/lib/auth";
import type { NewBooking } from "@/lib/booking";
import { jar } from "./setup";

process.env.UPLOADS_DIR ??= mkdtempSync(path.join(tmpdir(), "ga-test-"));

export async function prepare() {
  await migrate(getDb() as never, { migrationsFolder: "drizzle" });
  await seed(getDb());
}
export const PASSWORD = "correct horse battery";
export async function user(role: string, email: string, o: { verified?: boolean } = {}) {
  const [r] = await db.select().from(s.roles).where(eq(s.roles.key, role));
  const [u] = await db.insert(s.users).values({ email, name: `Test ${role}`, roleId: r.id, passwordHash: await hashPassword(PASSWORD), emailVerifiedAt: o.verified === false ? null : new Date() }).returning();
  return u;
}
export async function signIn(id: string | null) { jar.delete("ga_session"); if (id) await createSession(id); }

export async function course(o: { capacity?: number; certificate?: boolean; title?: string } = {}) {
  const [c] = await db.insert(s.courses).values({ status: "published", kind: "group_course", priceMode: "fixed", price: 100000, deposit: 30000, certificateEligible: o.certificate ?? true }).returning();
  const title = o.title ?? `Test course ${c.id.slice(0, 4)}`;
  await db.insert(s.translations).values({ entity: "courses", entityId: c.id, locale: "en", slug: `test-${c.id.slice(0, 8)}`, status: "published", data: { title } });
  const [g] = await db.insert(s.cohorts).values({ status: "published", courseId: c.id, name: "Group A", capacity: o.capacity ?? 10, startsAt: new Date(Date.now() + 7 * 864e5) }).returning();
  return { course: c, cohort: g, title };
}
export const booking = (o: Partial<NewBooking> & { email?: string } = {}): NewBooking => {
  const { email = "client@example.test", ...rest } = o;
  return { type: "smm_service", subject: "Test request", answers: {}, fields: [], locale: "en", customer: { name: "Test Client", email, locale: "en" }, ...rest };
};
/** Next's redirect() throws; this returns the target. */
export async function redirected(p: Promise<unknown>) {
  try { await p; } catch (e) { const d = (e as { digest?: string }).digest; if (d?.startsWith("NEXT_REDIRECT")) return d.split(";")[2]; throw e; }
  return null;
}
export const form = (o: Record<string, string | Blob>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");