import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";
import type { PgTable } from "drizzle-orm/pg-core";
import { db, getDb, schema as s } from "@/db";
import { seed } from "@/db/seed";
import { hashPassword } from "@/lib/password";
import { ACCOUNTS, PASSWORD } from "./accounts";

/** Builds a throwaway database in .data/e2e with clearly labelled test content. Never touches a real one. */
const dir = process.env.PGLITE_DIR!, uploads = process.env.UPLOADS_DIR!;
if (process.env.DATABASE_URL || !dir?.includes("e2e") || !uploads?.includes("e2e")) throw new Error("Refusing to run outside the e2e database");
rmSync(dir, { recursive: true, force: true }); rmSync(uploads, { recursive: true, force: true });

/** A grey gradient, so that layouts can be judged without using anybody's photos. */
function png(w: number, h: number, from: number, to: number) {
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), out = Buffer.alloc(b.length + 8); out.writeUInt32BE(d.length); b.copy(out, 4); out.writeUInt32BE(crc32(b), b.length + 4); return out; };
  const raw = Buffer.alloc(h * (w + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = from + ((to - from) * (x / w + y / h)) / 2;
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function main() {
  await migrate(getDb() as never, { migrationsFolder: "drizzle" });
  await seed(getDb());
  const passwordHash = await hashPassword(PASSWORD);
  const roles = await db.select().from(s.roles);
  for (const [role, email] of Object.entries(ACCOUNTS)) {
    const key = role.startsWith("student") ? "student" : role;
    await db.insert(s.users).values({ email, name: `Test ${role}`, passwordHash, roleId: roles.find((r) => r.key === key)!.id, emailVerifiedAt: new Date(), locale: "en" });
  }
  const file = async (name: string, body: Buffer, mime: string, visibility = "public") => {
    const key = `e2e/${name}`;
    mkdirSync(path.dirname(path.join(uploads, key)), { recursive: true });
    writeFileSync(path.join(uploads, key), body);
    return (await db.insert(s.media).values({ filename: name, mime, size: body.length, storageKey: key, driver: "local", visibility, alt: { en: "Test image", ru: "Тестовое изображение", hy: "Փորձնական նկար" } }).returning())[0].id;
  };
  const add = async (table: PgTable, entity: string, values: Record<string, unknown>, text: (l: "hy" | "ru" | "en") => Record<string, unknown>, slug?: string) => {
    const [row] = (await db.insert(table).values({ status: "published", ...values } as never).returning()) as { id: string }[];
    for (const l of ["hy", "ru", "en"] as const) await db.insert(s.translations).values({ entity, entityId: row.id, locale: l, status: "published", slug: slug ? `${slug}-${l}` : null, data: text(l) });
    return row.id;
  };
  const T = { hy: "Թեստ", ru: "Тест", en: "Test" };

  const portrait = await file("portrait.png", png(900, 1200, 60, 210), "image/png");
  await db.insert(s.settings).values({ key: "brand", value: { portraitId: portrait } });
  const cat = await add(s.projectCategories, "projectCategories", {}, (l) => ({ title: `${T[l]} A` }));
  for (let i = 1; i <= 5; i++) {
    const cover = await file(`cover-${i}.png`, png(i % 2 ? 1200 : 900, i % 2 ? 900 : 1200, 30 * i, 255 - 25 * i), "image/png");
    await add(s.projects, "projects", { coverId: cover, gallery: i === 1 ? [portrait, cover] : [], isReel: i > 2, featured: true, categoryId: i % 2 ? cat : null, externalUrl: "https://www.instagram.com/gohars.reels/", platform: "instagram", sortOrder: i }, (l) => ({ title: `${T[l]} project ${i}`, summary: `${T[l]}. Lorem ipsum dolor sit amet.`, results: i === 1 ? "Unverified number 999" : "" }), `project-${i}`);
  }
  await add(s.articles, "articles", { coverId: portrait }, (l) => ({ title: `${T[l]} article`, excerpt: "Lorem ipsum dolor sit amet.", content: "<h2>Lorem ipsum</h2><p>Dolor sit amet, consectetur adipiscing elit.</p><blockquote>Sed do eiusmod</blockquote>" }), "article");
  await add(s.testimonials, "testimonials", { rating: 5 }, (l) => ({ title: `${T[l]} client`, role: T[l], text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit." }));
  await add(s.experiences, "experiences", { startDate: new Date("2024-02-01") }, (l) => ({ title: `${T[l]} role`, place: T[l], description: "Lorem ipsum" }));
  await add(s.statistics, "statistics", { value: "12", source: "test" }, (l) => ({ title: T[l] }));

  const program = async (kind: string, name: string) => {
    const courseId = await add(s.courses, "courses", { kind, priceMode: "fixed", price: 80000, deposit: 20000, durationMin: 90, certificateEligible: true, coverId: portrait }, (l) => ({ title: `${T[l]} ${name}`, summary: "Lorem ipsum dolor sit amet.", description: "<p>Lorem ipsum dolor sit amet.</p>", objectives: "One\nTwo\nThree" }), name.toLowerCase().replace(/ /g, "-"));
    const [g] = await db.insert(s.cohorts).values({ status: "published", courseId, name: `${name} group`, capacity: 6, startsAt: new Date(Date.now() + 10 * 864e5) }).returning();
    const mod = await add(s.courseModules, "courseModules", { courseId }, (l) => ({ title: `${T[l]} module` }));
    const lesson = await add(s.lessons, "lessons", { moduleId: mod }, (l) => ({ title: `${T[l]} lesson`, content: `<p>Private lesson of ${name}</p>` }));
    await db.insert(s.classSessions).values({ status: "published", cohortId: g.id, title: "First class", startsAt: new Date(Date.now() + 10 * 864e5), durationMin: 90, location: "Test room" });
    const doc = await file(`${name}.pdf`, Buffer.from("%PDF-1.4\n% test file\n"), "application/pdf", "private");
    await add(s.materials, "materials", { courseId, lessonId: lesson, mediaId: doc }, (l) => ({ title: `${T[l]} handout of ${name}` }));
    return { courseId, cohortId: g.id, doc };
  };
  const alpha = await program("group_course", "Alpha"), beta = await program("group_course", "Beta");
  await program("workshop", "Gamma");

  // One confirmed enrolment for each test student.
  for (const [role, p] of [["student_a", alpha], ["student_b", beta]] as const) {
    const [u] = await db.select().from(s.users).where(eq(s.users.email, ACCOUNTS[role]));
    const [c] = await db.insert(s.customers).values({ name: u.name, email: u.email, userId: u.id, locale: "en" }).returning();
    const [title] = await db.select().from(s.translations).where(and(eq(s.translations.entityId, p.courseId), eq(s.translations.locale, "en")));
    const [b] = await db.insert(s.bookings).values({ reference: `GA-T-${role}`, publicToken: `test-token-${role}-0000000000000000`, type: "group_course", status: "confirmed", customerId: c.id, courseId: p.courseId, cohortId: p.cohortId, subject: String(title.data.title), priceTotal: 80000, deposit: 20000, locale: "en" }).returning();
    await db.insert(s.enrollments).values({ bookingId: b.id, courseId: p.courseId, cohortId: p.cohortId, userId: u.id, status: "active" });
  }
  for (let w = 0; w < 7; w++) await db.insert(s.availabilityRules).values({ status: "published", weekday: w, startTime: "10:00", endTime: "18:00" });
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/fixtures.json", JSON.stringify({ alphaDoc: alpha.doc, betaDoc: beta.doc }));
  console.log("e2e database is ready");
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
