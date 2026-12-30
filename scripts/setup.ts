import "dotenv/config";
import { eq } from "drizzle-orm";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { getDb, schema as s } from "@/db";
import { seed } from "@/db/seed";
import { hashPassword } from "@/lib/password";

/** Safe to run on every deploy: migrations and seed only add what is missing. */
async function main() {
  if (process.env.VERCEL) {
    const missing = ["DATABASE_URL", "APP_SECRET"].filter((k) => !process.env[k]);
    if (missing.length) throw new Error(`Set these environment variables in Vercel first: ${missing.join(", ")}`);
  }
  const db = getDb();
  if (process.env.DATABASE_URL) await migratePg(db, { migrationsFolder: "drizzle" });
  else await migrateLite(db as never, { migrationsFolder: "drizzle" });
  await seed(db);

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.ADMIN_PASSWORD;
  const [role] = await db.select().from(s.roles).where(eq(s.roles.key, "super_admin"));
  const [admin] = await db.select().from(s.users).where(eq(s.users.roleId, role.id)).limit(1);
  if (admin) console.log("Super Admin already exists.");
  else if (email && password && password.length >= 10) {
    await db.insert(s.users).values({ email, name: "Gohar Abroyan", passwordHash: await hashPassword(password), roleId: role.id, emailVerifiedAt: new Date() });
    console.log("Super Admin created.");
  } else console.warn("No Super Admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) and run `npm run db:setup` again.");
  console.log("Database is ready.");
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
