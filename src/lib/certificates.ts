import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { db, schema as s } from "@/db";
import { siteUrl } from "./env";
import { InputError } from "./docs";
import { dateKey, TZ } from "./time";
import type { Locale } from "./types";

/** Unmet conditions; an empty list means a certificate may be issued. */
export async function certificateBlockers(enrollmentId: string): Promise<string[]> {
  const [r] = await db.select({ e: s.enrollments, c: s.courses }).from(s.enrollments).innerJoin(s.courses, eq(s.courses.id, s.enrollments.courseId)).where(eq(s.enrollments.id, enrollmentId));
  if (!r) return ["Enrollment not found"];
  const out: string[] = [];
  if (!r.c.certificateEligible) out.push("This program does not offer a certificate");
  if (r.e.status !== "completed") out.push("Enrollment is not completed");
  if (r.c.minAttendance > 0) {
    const pct = await attendancePercent(enrollmentId, r.e.cohortId);
    if (pct === null || pct < r.c.minAttendance) out.push(`Attendance ${pct ?? 0}% is below ${r.c.minAttendance}%`);
  }
  const [has] = await db.select().from(s.certificates).where(and(eq(s.certificates.enrollmentId, enrollmentId), isNull(s.certificates.revokedAt)));
  if (has) out.push("A certificate is already issued");
  return out;
}

export async function attendancePercent(enrollmentId: string, cohortId: string | null) {
  if (!cohortId) return null;
  const sessions = await db.select({ id: s.classSessions.id, at: s.classSessions.startsAt }).from(s.classSessions).where(and(eq(s.classSessions.cohortId, cohortId), eq(s.classSessions.status, "published")));
  const past = sessions.filter((x) => x.at < new Date());
  if (!past.length) return null;
  const marks = await db.select().from(s.attendance).where(and(eq(s.attendance.enrollmentId, enrollmentId), eq(s.attendance.present, true)));
  return Math.round((marks.filter((m) => past.some((p) => p.id === m.sessionId)).length / past.length) * 100);
}

export async function issueCertificate(enrollmentId: string, templateId: string | null, locale: Locale) {
  const blockers = await certificateBlockers(enrollmentId);
  if (blockers.length) throw new InputError(blockers.join(". "));
  const [r] = await db.select({ name: s.customers.name, courseId: s.enrollments.courseId, subject: s.bookings.subject }).from(s.enrollments)
    .innerJoin(s.bookings, eq(s.bookings.id, s.enrollments.bookingId)).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).where(eq(s.enrollments.id, enrollmentId));
  const [title] = await db.select().from(s.translations).where(and(eq(s.translations.entity, "courses"), eq(s.translations.entityId, r.courseId), eq(s.translations.locale, locale)));
  const code = `GA-${randomBytes(5).toString("hex").toUpperCase()}`;
  const [row] = await db.insert(s.certificates).values({ code, enrollmentId, templateId, studentName: r.name, courseTitle: String(title?.data.title ?? r.subject), locale }).returning();
  return row;
}

const font = (n: string) => readFile(path.join(process.cwd(), "assets/fonts", `${n}.ttf`));
const isArmenian = (c: string) => /[\u0530-\u058f\ufb13-\ufb17]/.test(c);
type Pair = { base: PDFFont; hy: PDFFont };

/** No single embedded font covers all three scripts, so text is split into runs. */
function runs(text: string, f: Pair) {
  const out: { t: string; f: PDFFont }[] = [];
  for (const c of text) {
    const font = isArmenian(c) ? f.hy : f.base;
    const last = out.at(-1);
    if (last?.f === font) last.t += c; else out.push({ t: c, f: font });
  }
  return out;
}
const width = (t: string, f: Pair, size: number) => runs(t, f).reduce((w, r) => w + r.f.widthOfTextAtSize(r.t, size), 0);
function wrap(text: string, f: Pair, size: number, max: number) {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next, f, size) > max) { out.push(line); line = word; } else line = next;
  }
  return line ? [...out, line] : out;
}

export async function certificatePdf(code: string) {
  const [c] = await db.select().from(s.certificates).where(eq(s.certificates.code, code));
  if (!c) return null;
  const [tpl] = c.templateId ? await db.select().from(s.certificateTemplates).where(eq(s.certificateTemplates.id, c.templateId)) : [];
  const [tt] = tpl ? await db.select().from(s.translations).where(and(eq(s.translations.entity, "certificateTemplates"), eq(s.translations.entityId, tpl.id), eq(s.translations.locale, c.locale))) : [];
  const heading = String(tt?.data.heading ?? { hy: "Հավաստագիր", ru: "Сертификат", en: "Certificate" }[c.locale]);
  const body = String(tt?.data.body ?? { hy: "հաջողությամբ ավարտել է", ru: "успешно завершил(а) программу", en: "has successfully completed" }[c.locale]);

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  // Whole fonts on purpose: fontkit's subsets lose letters in several PDF viewers. The Armenian pair is added only when it is needed.
  const embed = async (n: string) => pdf.embedFont(await font(n), { features: { liga: false, clig: false, dlig: false } });
  const [r1, b1] = await Promise.all([embed("NotoSerif-Regular"), embed("NotoSerif-Bold")]);
  const [r2, b2] = [heading, body, c.studentName, c.courseTitle, tpl?.signatory ?? ""].some(isArmenian) ? await Promise.all([embed("NotoSerifArmenian-Regular"), embed("NotoSerifArmenian-Bold")]) : [r1, b1];
  const reg: Pair = { base: r1, hy: r2 }, bold: Pair = { base: b1, hy: b2 };
  const page = pdf.addPage([842, 595]);
  const ink = tpl?.dark ? rgb(1, 1, 1) : rgb(0, 0, 0), paper = tpl?.dark ? rgb(0, 0, 0) : rgb(1, 1, 1);
  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: paper });
  page.drawRectangle({ x: 28, y: 28, width: 786, height: 539, borderColor: ink, borderWidth: 1 });
  const draw = (t: string, x: number, y: number, size: number, f: Pair) => { for (const r of runs(t, f)) { page.drawText(r.t, { x, y, size, font: r.f, color: ink }); x += r.f.widthOfTextAtSize(r.t, size); } };
  const fit = (t: string, f: Pair, size: number, max: number) => { while (size > 12 && width(t, f, size) > max) size--; return size; };
  draw("GOHAR ABROYAN", 64, 510, 14, bold);
  draw(heading, 64, 410, fit(heading, bold, 56, 714), bold);
  draw(c.studentName, 64, 335, fit(c.studentName, reg, 32, 714), reg);
  let y = 295;
  for (const l of wrap(body, reg, 14, 714)) { draw(l, 64, y, 14, reg); y -= 20; }
  y -= 14;
  for (const l of wrap(c.courseTitle, bold, 22, 714).slice(0, 3)) { draw(l, 64, y, 22, bold); y -= 28; }
  page.drawLine({ start: { x: 64, y: 118 }, end: { x: 778, y: 118 }, thickness: 1, color: ink });
  draw(tpl?.signatory ?? "Gohar Abroyan", 64, 92, 12, bold);
  draw(dateKey(c.issuedAt, TZ).split("-").reverse().join("."), 64, 72, 11, reg);
  const verify = `${siteUrl()}/${c.locale}/certificate/${c.code}`;
  draw(c.code, 778 - width(c.code, bold, 12), 92, 12, bold);
  draw(verify, 778 - width(verify, reg, 9), 72, 9, reg);
  if (c.revokedAt) draw("REVOKED", 300, 470, 40, bold);
  pdf.setTitle(`${heading} — ${c.code}`);
  return pdf.save();
}