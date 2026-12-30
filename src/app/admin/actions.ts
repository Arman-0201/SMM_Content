"use server";
import { and, count, eq, inArray, ne } from "drizzle-orm";
import { head } from "@vercel/blob";
import { db, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { assertPerm, Forbidden, getUser, hashPassword, issueToken, type CurrentUser } from "@/lib/auth";
import { BookingError, changeStatus, setSchedule, settlePayment } from "@/lib/booking";
import { bustCache } from "@/lib/cache";
import { issueCertificate } from "@/lib/certificates";
import { deleteDoc, duplicateDoc, InputError, isUuid, mediaUsage, reorderDocs, saveDoc, saveTranslations, type DocInput, type TrInput } from "@/lib/docs";
import { siteUrl } from "@/lib/env";
import { checkFile, FileRejected } from "@/lib/file-types";
import { isEmail } from "@/lib/forms";
import { notify, resend } from "@/lib/notify";
import { ALL_PERMISSIONS, can, type Permission } from "@/lib/permissions";
import { RESOURCES } from "@/lib/resources";
import { cleanSections } from "@/lib/sections";
import { settingSchemas, type SettingKey } from "@/lib/settings";
import { readHead, removeStored, store } from "@/lib/storage";
import { fromLocalInput, TZ } from "@/lib/time";
import { isLocale, LOCALES, type BookingStatus, type Locale } from "@/lib/types";

export type Result<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };

const BOOKING_MSG: Record<string, string> = {
  conflict: "This time overlaps another booking", full: "The group is full", closed: "Enrollment is closed", transition: "This status change is not allowed",
  notFound: "Item no longer exists", slot: "This time is not available", amount: "The amount is invalid",
};
async function run<T>(perm: Permission, fn: (u: CurrentUser) => Promise<T>): Promise<Result<T>> {
  try {
    const u = await assertPerm(perm);
    const data = await fn(u);
    bustCache();
    return { ok: true, data };
  } catch (e) {
    if (e instanceof Forbidden || e instanceof InputError || e instanceof FileRejected) return { ok: false, error: e.message };
    if (e instanceof BookingError) return { ok: false, error: BOOKING_MSG[e.code] };
    if (e instanceof Error && e.name.includes("ZodError")) return { ok: false, error: "Some section fields are invalid. Check links and text length" };
    const code = (e as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") return { ok: false, error: "This key or address is already used" };
    if (code === "23503") return { ok: false, error: "This item is used elsewhere" };
    console.error("admin action failed", e);
    return { ok: false, error: "Something went wrong. Nothing was saved" };
  }
}
const resource = (key: string) => {
  const r = Object.hasOwn(RESOURCES, key) ? RESOURCES[key] : null;
  if (!r) throw new InputError("Unknown content type");
  return r;
};
const permFor = (key: string): Permission => `${(Object.hasOwn(RESOURCES, key) ? RESOURCES[key].module : "settings")}.write`;

/* ── Content ── */
export async function saveDocAction(key: string, input: DocInput) {
  return run(permFor(key), async (u) => {
    const r = resource(key);
    const id = await saveDoc(r, input);
    await audit(u.id, input.id ? "update" : "create", key, id, input.status);
    return { id };
  });
}
export async function setDocStatusAction(key: string, ids: string[], status: "draft" | "published" | "archived") {
  return run(permFor(key), async (u) => {
    const table = resource(key).table as unknown as typeof s.services;
    if (!["draft", "published", "archived"].includes(status) || !ids.every(isUuid)) throw new InputError("Invalid request");
    await db.update(table).set({ status }).where(inArray(table.id, ids));
    for (const id of ids) await audit(u.id, status, key, id);
  });
}
export async function deleteDocAction(key: string, id: string) {
  return run(permFor(key), async (u) => { await deleteDoc(resource(key), id); await audit(u.id, "delete", key, id); });
}
export async function duplicateDocAction(key: string, id: string) {
  return run(permFor(key), async (u) => { const n = await duplicateDoc(resource(key), id); await audit(u.id, "duplicate", key, n); return { id: n }; });
}
export async function reorderDocsAction(key: string, ids: string[]) {
  return run(permFor(key), async () => { if (!ids.every(isUuid)) throw new InputError("Invalid request"); await reorderDocs(resource(key), ids); });
}

/* ── Pages ── */
const pageFields = [
  { name: "title", label: "Title", type: "text" as const, t: true, required: true, max: 200 },
  { name: "seoTitle", label: "SEO title", type: "text" as const, t: true, max: 70 },
  { name: "seoDescription", label: "SEO description", type: "textarea" as const, t: true, max: 170 },
];
export async function savePageAction(id: string | null, input: { key: string; sections: unknown; tr: TrInput; publish: boolean }) {
  return run("content.write", async (u) => {
    const sections = cleanSections(input.sections);
    const out = await db.transaction(async (tx) => {
      let pageId = id;
      if (!pageId) {
        if (!/^[a-z][a-z0-9-]{1,60}$/.test(input.key)) throw new InputError("Address: use latin letters, digits and dashes");
        const reserved = ["portal", "login", "register", "reset", "forgot", "verify", "book", "request", "certificate", "preview"];
        if (reserved.includes(input.key)) throw new InputError("This address is reserved");
        [{ id: pageId }] = await tx.insert(s.pages).values({ key: input.key, draft: sections }).returning({ id: s.pages.id });
      }
      const live = input.publish ? { live: sections, status: "published", publishedAt: new Date() } : {};
      const done = await tx.update(s.pages).set({ draft: sections, ...live }).where(eq(s.pages.id, pageId!)).returning({ id: s.pages.id });
      if (!done.length) throw new InputError("Item no longer exists");
      await saveTranslations(tx, "pages", pageId!, pageFields, input.tr);
      return pageId!;
    });
    await audit(u.id, input.publish ? "publish" : "save-draft", "pages", out);
    return { id: out };
  });
}
export async function unpublishPageAction(id: string) {
  return run("content.write", async (u) => { await db.update(s.pages).set({ status: "draft" }).where(eq(s.pages.id, id)); await audit(u.id, "unpublish", "pages", id); });
}
export async function deletePageAction(id: string) {
  return run("content.write", async (u) => {
    const gone = await db.delete(s.pages).where(and(eq(s.pages.id, id), eq(s.pages.system, false))).returning();
    if (!gone.length) throw new InputError("System pages cannot be deleted");
    await db.delete(s.translations).where(and(eq(s.translations.entity, "pages"), eq(s.translations.entityId, id)));
    await audit(u.id, "delete", "pages", id);
  });
}

/* ── Media ── */
export async function uploadMediaAction(fd: FormData) {
  return run("media.write", async (u) => {
    const files = fd.getAll("file").filter((x): x is File => x instanceof File && x.size > 0);
    if (!files.length) throw new InputError("Choose a file");
    const folder = fd.get("folderId");
    const out = [];
    for (const f of files) {
      const [m] = await db.insert(s.media).values({ ...(await store(f)), filename: f.name.slice(0, 200), visibility: fd.get("private") ? "private" : "public", folderId: isUuid(folder) ? folder : null, uploadedBy: u.id }).returning();
      await audit(u.id, "upload", "media", m.id, f.name);
      out.push({ id: m.id, mime: m.mime, filename: m.filename });
    }
    return out;
  });
}
/** Registers a large file the browser sent directly to Blob storage, after checking what was really stored. */
export async function registerBlobAction(o: { pathname: string; filename: string; folderId?: string | null; isPrivate?: boolean }) {
  return run("media.write", async (u) => {
    if (!/^uploads\/[\w./-]+$/.test(o.pathname)) throw new InputError("Invalid request");
    const info = await head(o.pathname);
    const bytes = await readHead(o.pathname);
    try {
      if (!bytes) throw new FileRejected("File content does not match its type");
      const type = checkFile(o.pathname, info.contentType, bytes, info.size, 500);
      const [m] = await db.insert(s.media).values({ storageKey: o.pathname, driver: "blob", mime: type.mime, size: info.size, filename: o.filename.slice(0, 200), visibility: o.isPrivate ? "private" : "public", folderId: isUuid(o.folderId) ? o.folderId : null, uploadedBy: u.id }).returning();
      await audit(u.id, "upload", "media", m.id, o.filename);
      return { id: m.id, mime: m.mime, filename: m.filename };
    } catch (e) {
      if (e instanceof FileRejected) await removeStored({ driver: "blob", storageKey: o.pathname });
      throw e;
    }
  });
}
export async function updateMediaAction(id: string, o: { alt: Record<string, string>; folderId: string | null; visibility: string; filename: string }) {
  return run("media.write", async (u) => {
    const alt = Object.fromEntries(LOCALES.map((l) => [l, String(o.alt[l] ?? "").slice(0, 300)]));
    await db.update(s.media).set({ alt, folderId: isUuid(o.folderId) ? o.folderId : null, visibility: o.visibility === "private" ? "private" : "public", filename: o.filename.slice(0, 200) }).where(eq(s.media.id, id));
    await audit(u.id, "update", "media", id);
  });
}
export async function replaceMediaAction(id: string, fd: FormData) {
  return run("media.write", async (u) => {
    const f = fd.get("file");
    const [old] = await db.select().from(s.media).where(eq(s.media.id, id));
    if (!old || !(f instanceof File) || !f.size) throw new InputError("Choose a file");
    const next = await store(f);
    if (next.mime.split("/")[0] !== old.mime.split("/")[0]) { await removeStored(next); throw new InputError("Replace with a file of the same kind"); }
    await db.update(s.media).set({ ...next, filename: f.name.slice(0, 200) }).where(eq(s.media.id, id));
    await removeStored(old);
    await audit(u.id, "replace", "media", id, f.name);
  });
}
export async function deleteMediaAction(id: string) {
  return run("media.write", async (u) => {
    const used = await mediaUsage(id);
    if (used.length) throw new InputError(`File is in use: ${used.join(", ")}`);
    const [m] = await db.delete(s.media).where(eq(s.media.id, id)).returning();
    if (m) await removeStored(m);
    await audit(u.id, "delete", "media", id, m?.filename);
  });
}

/* ── Bookings and payments ── */
export async function bookingStatusAction(id: string, to: BookingStatus, message: string) {
  return run("bookings.write", async (u) => {
    if (to === "paid" || to === "partially_paid") throw new BookingError("transition");
    const r = await changeStatus(id, to, { userId: u.id, message: message.trim().slice(0, 2000) || undefined });
    return { mail: r.mail, invite: r.invite };
  });
}
export async function bookingScheduleAction(id: string, when: string, durationMin: number) {
  return run("bookings.write", async (u) => {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(when) || !(durationMin >= 10 && durationMin <= 1440)) throw new InputError("Choose a date, time and length");
    await setSchedule(id, fromLocalInput(when, TZ), durationMin, u.id);
  });
}
export async function bookingPriceAction(id: string, total: string, deposit: string, currency: string) {
  return run("payments.write", async (u) => {
    const t = total === "" ? null : Number(total), d = deposit === "" ? null : Number(deposit);
    if ((t !== null && !(t >= 0)) || (d !== null && !(d >= 0 && d <= (t ?? 0))) || !["AMD", "USD", "EUR", "RUB"].includes(currency)) throw new BookingError("amount");
    await db.update(s.bookings).set({ priceTotal: t, deposit: d, currency }).where(eq(s.bookings.id, id));
    await audit(u.id, "price", "bookings", id, `${t} ${currency}`);
  });
}
export async function recordPaymentAction(bookingId: string, amount: string, ref: string) {
  return run("payments.write", async (u) => {
    const n = Number(amount);
    const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, bookingId));
    if (!b || !(n > 0)) throw new BookingError("amount");
    if (["pending", "under_review", "info_requested", "rejected", "cancelled", "expired"].includes(b.status)) throw new InputError("Approve the booking before recording a payment");
    const [p] = await db.insert(s.payments).values({ bookingId, provider: "manual", amount: n, currency: b.currency, billNo: `M-${b.reference}-${Date.now().toString(36)}`, transactionRef: ref.slice(0, 200) || null }).returning();
    return settlePayment(p.id, { userId: u.id, ref: ref.slice(0, 200) || undefined });
  });
}
export async function refundPaymentAction(id: string) {
  return run("payments.write", async (u) => {
    const done = await db.update(s.payments).set({ status: "refunded" }).where(and(eq(s.payments.id, id), eq(s.payments.status, "paid"))).returning();
    if (!done.length) throw new BookingError("transition");
    await audit(u.id, "payment:refunded", "payments", id);
  });
}
export async function addNoteAction(target: { bookingId?: string; leadId?: string; customerId?: string }, body: string) {
  return run(target.bookingId ? "bookings.write" : "crm.write", async (u) => {
    if (!body.trim()) throw new InputError("Write a note");
    await db.insert(s.activity).values({ ...target, kind: "note", internal: true, body: body.trim().slice(0, 5000), userId: u.id });
  });
}
export async function archiveBookingAction(id: string, archived: boolean) {
  return run("bookings.write", async (u) => { await db.update(s.bookings).set({ archived }).where(eq(s.bookings.id, id)); await audit(u.id, archived ? "archive" : "restore", "bookings", id); });
}

/* ── CRM ── */
export async function updateLeadAction(id: string, o: { status: string; category: string }) {
  return run("crm.write", async (u) => {
    if (!["new", "in_progress", "won", "lost", "archived"].includes(o.status)) throw new InputError("Invalid request");
    await db.update(s.leads).set({ status: o.status, category: o.category.trim().slice(0, 80) || null }).where(eq(s.leads.id, id));
    await audit(u.id, `status:${o.status}`, "leads", id);
  });
}
export async function updateCustomerAction(id: string, o: { name: string; phone: string; company: string; category: string; archived: boolean }) {
  return run("crm.write", async (u) => {
    if (!o.name.trim()) throw new InputError("Name: required");
    await db.update(s.customers).set({ name: o.name.trim().slice(0, 120), phone: o.phone.slice(0, 40) || null, company: o.company.slice(0, 160) || null, category: o.category.slice(0, 80) || null, archived: o.archived }).where(eq(s.customers.id, id));
    await audit(u.id, "update", "customers", id);
  });
}

/* ── Education ── */
export async function progressNoteAction(enrollmentId: string, body: string, shared: boolean) {
  return run("education.write", async (u) => {
    if (!body.trim()) throw new InputError("Write a note");
    await db.insert(s.progressNotes).values({ enrollmentId, body: body.trim().slice(0, 5000), shared, userId: u.id });
  });
}
export async function attendanceAction(enrollmentId: string, sessionId: string, present: boolean) {
  return run("education.write", async () => {
    const [ok] = await db.select({ id: s.enrollments.id }).from(s.enrollments).innerJoin(s.classSessions, eq(s.classSessions.cohortId, s.enrollments.cohortId)).where(and(eq(s.enrollments.id, enrollmentId), eq(s.classSessions.id, sessionId)));
    if (!ok) throw new InputError("Invalid request");
    await db.insert(s.attendance).values({ enrollmentId, sessionId, present }).onConflictDoUpdate({ target: [s.attendance.sessionId, s.attendance.enrollmentId], set: { present } });
  });
}
export async function issueCertificateAction(enrollmentId: string, templateId: string, locale: string) {
  return run("education.write", async (u) => {
    const c = await issueCertificate(enrollmentId, isUuid(templateId) ? templateId : null, isLocale(locale) ? locale : "hy");
    await audit(u.id, "issue", "certificates", c.id, c.code);
    const [to] = await db.select({ email: s.customers.email, name: s.customers.name, locale: s.customers.locale, bookingId: s.bookings.id }).from(s.enrollments).innerJoin(s.bookings, eq(s.bookings.id, s.enrollments.bookingId)).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).where(eq(s.enrollments.id, enrollmentId));
    await notify({ template: "certificate_issued", to: to.email, locale: to.locale as Locale, vars: { name: to.name, subject: c.courseTitle, reference: c.code, link: `${siteUrl()}/${c.locale}/certificate/${c.code}` }, bookingId: to.bookingId });
    return { code: c.code };
  });
}
export async function revokeCertificateAction(id: string, reason: string) {
  return run("education.write", async (u) => { await db.update(s.certificates).set({ revokedAt: new Date(), revokeReason: reason.slice(0, 300) || null }).where(eq(s.certificates.id, id)); await audit(u.id, "revoke", "certificates", id, reason); });
}

/* ── System ── */
export async function saveSettingsAction(key: SettingKey, value: Record<string, unknown>) {
  return run("settings.write", async (u) => {
    if (!Object.hasOwn(settingSchemas, key)) throw new InputError("Invalid request");
    const p = settingSchemas[key].safeParse(value);
    if (!p.success) throw new InputError(p.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    if (key === "contact") { const e = (p.data as { email: string }).email; if (e && !isEmail(e)) throw new InputError("Email: invalid"); }
    await db.insert(s.settings).values({ key, value: p.data as Record<string, unknown> }).onConflictDoUpdate({ target: s.settings.key, set: { value: p.data as Record<string, unknown>, updatedAt: new Date() } });
    await audit(u.id, "update", "settings", key);
  });
}
export async function resendAction(id: string) {
  return run("settings.write", async () => { const r = await resend(id); if (!r) throw new InputError("This message cannot be sent again"); return { status: r }; });
}

async function targetUser(id: string, actor: CurrentUser) {
  const [t] = await db.select({ u: s.users, role: s.roles.key }).from(s.users).innerJoin(s.roles, eq(s.roles.id, s.users.roleId)).where(eq(s.users.id, id));
  if (!t) throw new InputError("Item no longer exists");
  if (t.role === "super_admin" && actor.roleKey !== "super_admin") throw new Forbidden();
  return t;
}
/** Nobody can hand out more access than they hold. */
async function grantableRole(roleId: string, actor: CurrentUser) {
  const [r] = await db.select().from(s.roles).where(eq(s.roles.id, roleId));
  if (!r) throw new InputError("Role: required");
  if (actor.roleKey !== "super_admin" && (r.key === "super_admin" || !r.permissions.every((p) => can(actor, p as Permission)))) throw new Forbidden();
  return r;
}
async function keepOneSuperAdmin(id: string) {
  const [{ n }] = await db.select({ n: count() }).from(s.users).innerJoin(s.roles, eq(s.roles.id, s.users.roleId)).where(and(eq(s.roles.key, "super_admin"), eq(s.users.disabled, false), ne(s.users.id, id)));
  if (!n) throw new InputError("At least one active Super Admin is required");
}
export async function saveUserAction(id: string | null, o: { name: string; email: string; roleId: string; password: string; disabled: boolean; verified: boolean }) {
  // Education managers may look after student accounts; everything else needs users.write.
  const actor = await getUser();
  const student = (await db.select().from(s.roles).where(eq(s.roles.key, "student")))[0];
  const studentOnly = o.roleId === student.id && !can(actor, "users.write");
  return run(studentOnly ? "education.write" : "users.write", async (u) => {
    const email = o.email.trim().toLowerCase();
    if (!o.name.trim() || !isEmail(email)) throw new InputError("Name and a valid email are required");
    if (o.password && o.password.length < 10) throw new InputError("Password: at least 10 characters");
    await grantableRole(o.roleId, u);
    let userId = id;
    if (id) {
      const t = await targetUser(id, u);
      if (studentOnly && t.role !== "student") throw new Forbidden();
      if (t.role === "super_admin" && (o.disabled || t.u.roleId !== o.roleId)) await keepOneSuperAdmin(id);
      await db.update(s.users).set({ name: o.name.trim().slice(0, 120), email, roleId: o.roleId, disabled: o.disabled, emailVerifiedAt: o.verified ? (t.u.emailVerifiedAt ?? new Date()) : null, ...(o.password ? { passwordHash: await hashPassword(o.password) } : {}) }).where(eq(s.users.id, id));
      if (o.disabled || o.password || t.u.roleId !== o.roleId) await db.delete(s.sessions).where(eq(s.sessions.userId, id));
    } else {
      [{ id: userId }] = await db.insert(s.users).values({ name: o.name.trim().slice(0, 120), email, roleId: o.roleId, disabled: o.disabled, emailVerifiedAt: o.verified ? new Date() : null, passwordHash: o.password ? await hashPassword(o.password) : null }).returning({ id: s.users.id });
    }
    await audit(u.id, id ? "update" : "create", "users", userId, email);
    return { id: userId! };
  });
}
/** A one-time set-password link, shown to the admin so that it works without an email provider. */
export async function inviteLinkAction(id: string) {
  const actor = await getUser();
  return run(can(actor, "users.write") ? "users.write" : "education.write", async (u) => {
    const t = await targetUser(id, u);
    if (t.role !== "student" && !can(u, "users.write")) throw new Forbidden();
    await audit(u.id, "invite-link", "users", id);
    return { link: `${siteUrl()}/${t.u.locale}/reset?token=${await issueToken(id, "reset", 72)}` };
  });
}
export async function saveRoleAction(id: string | null, o: { name: string; permissions: string[] }) {
  return run("users.write", async (u) => {
    if (u.roleKey !== "super_admin") throw new Forbidden();
    const permissions = o.permissions.filter((p) => (ALL_PERMISSIONS as string[]).includes(p));
    if (!o.name.trim()) throw new InputError("Name: required");
    if (id) {
      const [r] = await db.select().from(s.roles).where(eq(s.roles.id, id));
      if (!r || r.key === "super_admin" || r.key === "student") throw new InputError("This role cannot be changed");
      await db.update(s.roles).set({ name: o.name.trim(), permissions }).where(eq(s.roles.id, id));
    } else await db.insert(s.roles).values({ key: `role_${Date.now().toString(36)}`, name: o.name.trim(), permissions });
    await audit(u.id, "roles", "roles", id, o.name);
  });
}
export async function deleteRoleAction(id: string) {
  return run("users.write", async (u) => {
    if (u.roleKey !== "super_admin") throw new Forbidden();
    const gone = await db.delete(s.roles).where(and(eq(s.roles.id, id), eq(s.roles.system, false))).returning();
    if (!gone.length) throw new InputError("This role cannot be changed");
    await audit(u.id, "delete", "roles", id);
  });
}