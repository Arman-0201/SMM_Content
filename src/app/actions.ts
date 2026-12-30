"use server";
import { randomBytes } from "node:crypto";
import { and, eq, isNotNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { consumeToken, createSession, destroySession, getUser, hashPassword, issueToken, peekToken, verifyPassword } from "@/lib/auth";
import { BookingError, createBooking, fmtMoney, paidTotal, upsertCustomer } from "@/lib/booking";
import { amountDue, usesSlots } from "@/lib/booking-rules";
import { cohortOpen, DEFAULT_FORM, getCourses, getForm, getOpenCohorts, getPackages, getServices, str } from "@/lib/content";
import { integrations, siteUrl } from "@/lib/env";
import { FileRejected } from "@/lib/file-types";
import { isEmail, validateAnswers, type Answers, type FieldErrors } from "@/lib/forms";
import { IDRAM_URL, idramFields } from "@/lib/idram";
import { notify } from "@/lib/notify";
import { can, isStaff } from "@/lib/permissions";
import { clientKey, hit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { removeStored, store } from "@/lib/storage";
import { isLocale, type BookingType, type FormField, type Locale } from "@/lib/types";
import { bustCache } from "@/lib/cache";

export type SubmitResult =
  | { ok: true; reference?: string; token?: string; confirmed?: boolean }
  | { ok: false; error: "form" | "rate" | "server" | "slot" | "full" | "closed" | "file"; fields?: FieldErrors };

const loc = (v: unknown): Locale => (isLocale(v) ? v : "hy");
const ID = /^[0-9a-f-]{36}$/;

type Envelope = { locale: string; name: string; email: string; phone: string; preferred?: string; agree: boolean; website?: string; answers: Answers };
function readEnvelope(fd: FormData) {
  const d = JSON.parse(String(fd.get("data") ?? "{}")) as Envelope & Record<string, unknown>;
  const name = str(d.name).trim(), email = str(d.email).trim().toLowerCase(), phone = str(d.phone).trim();
  const errors: FieldErrors = {};
  if (!name) errors.name = "required"; else if (name.length > 120) errors.name = "tooLong";
  if (!email) errors.email = "required"; else if (!isEmail(email)) errors.email = "invalid";
  if (phone && !/^\+?[\d\s()-]{6,20}$/.test(phone)) errors.phone = "invalid";
  if (d.preferred === "phone" && !phone) errors.phone = "required";
  if (d.agree !== true) errors.agree = "required";
  return { d, errors, locale: loc(d.locale), contact: { name, email, phone: phone || null, preferredContact: ["email", "phone"].includes(str(d.preferred)) ? str(d.preferred) : null } };
}

/** Attachments are private: only staff can open them. */
async function storeFiles(fd: FormData, fields: FormField[]) {
  const field = fields.find((f) => f.type === "file" && f.enabled !== false);
  const files = fd.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  if (!files.length || !field) return {};
  if (files.length > 3) throw new FileRejected("Too many files");
  const ids: string[] = [];
  const saved: Awaited<ReturnType<typeof store>>[] = [];
  try {
    for (const f of files) {
      const x = await store(f, 4);
      saved.push(x);
      const [m] = await db.insert(s.media).values({ ...x, filename: f.name.slice(0, 200), visibility: "private" }).returning({ id: s.media.id });
      ids.push(m.id);
    }
  } catch (e) { await Promise.all(saved.map(removeStored)); throw e; }
  return { [field.key]: ids };
}

function failure(e: unknown): SubmitResult {
  if (e instanceof BookingError) return { ok: false, error: e.code === "slot" || e.code === "conflict" ? "slot" : e.code === "full" ? "full" : e.code === "closed" ? "closed" : "server" };
  if (e instanceof FileRejected) return { ok: false, error: "file" };
  console.error("submission failed", e);
  return { ok: false, error: "server" };
}

export async function submitLead(fd: FormData): Promise<SubmitResult> {
  try {
    const { d, errors, locale, contact } = readEnvelope(fd);
    if (d.website) return { ok: true }; // honeypot
    if (!(await hit(`lead:${await clientKey()}`, 6, 3600))) return { ok: false, error: "rate" };
    const kind = d.kind === "brief" ? "brief" : "contact";
    const form = await getForm(kind);
    if (!form) return { ok: false, error: "server" };
    const v = validateAnswers(form.fields, d.answers ?? {});
    const all = { ...errors, ...v.errors };
    if (Object.keys(all).length) return { ok: false, error: "form", fields: all };
    const files = await storeFiles(fd, form.fields);
    const lead = await db.transaction(async (tx) => {
      const c = await upsertCustomer(tx, { ...contact, locale, company: str(v.answers.business_name) || null });
      const [row] = await tx.insert(s.leads).values({ kind, customerId: c.id, answers: { ...v.answers, ...files }, fields: form.fields, locale }).returning();
      return row;
    });
    const vars = { name: contact.name, email: contact.email, subject: kind === "brief" ? "Business brief" : "Contact", reference: lead.id.slice(0, 8), date: "", amount: "" };
    await Promise.all([
      notify({ template: "lead_received", to: contact.email, locale, vars: { ...vars, link: siteUrl() } }),
      notify({ template: "admin_new_request", to: process.env.ADMIN_NOTIFY_EMAIL, locale: "hy", vars: { ...vars, link: `${siteUrl()}/admin/leads/${lead.id}` } }),
    ]);
    return { ok: true };
  } catch (e) { return failure(e); }
}

export async function submitBooking(fd: FormData): Promise<SubmitResult> {
  try {
    const { d, errors, locale, contact } = readEnvelope(fd);
    if (d.website) return { ok: true };
    if (!(await hit(`book:${await clientKey()}`, 8, 3600))) return { ok: false, error: "rate" };

    // Price, type and form always come from the database, never from the browser.
    const service = d.serviceId ? (await getServices(locale)).find((x) => x.id === d.serviceId) : undefined;
    const pack = d.packageId ? (await getPackages(locale)).find((x) => x.id === d.packageId && x.available) : undefined;
    const course = d.courseId ? (await getCourses(locale)).find((x) => x.id === d.courseId) : undefined;
    if ((!service && !course) || (pack && pack.serviceId !== service?.id) || (d.packageId && !pack)) return { ok: false, error: "server" };
    if (course && !course.enrollmentOpen) return { ok: false, error: "closed" };
    const cohorts = course ? (await getOpenCohorts()).filter((c) => c.courseId === course.id) : [];
    const cohortId = ID.test(str(d.cohortId)) ? str(d.cohortId) : null;
    if (cohorts.length && !cohortId) errors.cohort = "required";
    if (cohortId && !cohorts.some((c) => c.id === cohortId && cohortOpen(c))) return { ok: false, error: "full" };

    const type = (course ? course.kind : service!.bookingType) as BookingType;
    const form = await getForm(pack?.formId ?? course?.formId ?? service?.formId ?? DEFAULT_FORM[type]);
    const fields = form?.fields ?? [];
    const v = validateAnswers(fields, d.answers ?? {});
    const all = { ...errors, ...v.errors };
    if (Object.keys(all).length) return { ok: false, error: "form", fields: all };

    const startsAt = d.startsAt && usesSlots(type) ? new Date(str(d.startsAt)) : null;
    if (startsAt && Number.isNaN(startsAt.getTime())) return { ok: false, error: "slot" };
    const priced = pack ?? course ?? service!;
    const user = await getUser();
    const linked = user && user.verified && !isStaff(user) && user.email === contact.email ? user.id : null;
    const b = await createBooking({
      type, customer: { ...contact, locale, userId: linked }, locale, fields, answers: { ...v.answers, ...(await storeFiles(fd, fields)) },
      subject: [str((course ?? service!).t.title), pack && str(pack.t.title)].filter(Boolean).join(" · "),
      serviceId: service?.id, packageId: pack?.id, courseId: course?.id, cohortId, startsAt, durationMin: (course ?? service!).durationMin,
      priceTotal: priced.priceMode === "fixed" ? priced.price : null, deposit: priced.priceMode === "fixed" ? course?.deposit : null, currency: priced.currency, autoConfirm: service?.autoConfirm,
    });
    return { ok: true, reference: b.reference, token: b.publicToken, confirmed: b.status === "confirmed" };
  } catch (e) { return failure(e); }
}

export async function replyToRequest(token: string, body: string): Promise<{ ok: boolean }> {
  if (!body.trim() || !(await hit(`reply:${await clientKey()}`, 10, 3600))) return { ok: false };
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.publicToken, token));
  if (!b || b.status !== "info_requested") return { ok: false };
  await db.insert(s.activity).values({ bookingId: b.id, customerId: b.customerId, kind: "message_in", internal: false, body: body.trim().slice(0, 5000) });
  const { changeStatus } = await import("@/lib/booking");
  await changeStatus(b.id, "under_review");
  return { ok: true };
}

/** Creates a pending payment and returns the signed-by-Idram form target. Nothing is marked paid here. */
export async function startIdram(token: string): Promise<{ ok: true; url: string; fields: Record<string, string> } | { ok: false }> {
  const cfg = integrations();
  const st = await getSettings();
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.publicToken, token));
  if (!b || !cfg.idram || !st.payments.idramEnabled || b.currency !== "AMD" || !["awaiting_payment", "partially_paid"].includes(b.status)) return { ok: false };
  if (!(await hit(`pay:${b.id}`, 20, 3600))) return { ok: false };
  const due = amountDue(b.priceTotal, b.deposit, await paidTotal(b.id));
  if (due <= 0) return { ok: false };
  const billNo = `${b.reference}-${randomBytes(8).toString("hex")}`;
  await db.insert(s.payments).values({ bookingId: b.id, provider: "idram", amount: due, currency: "AMD", billNo });
  return { ok: true, url: IDRAM_URL, fields: idramFields({ billNo, amount: due, description: `${b.reference} ${fmtMoney(due)}`, locale: b.locale }) };
}

/* ── Accounts ── */
export type AuthResult = { ok: boolean; error?: "badLogin" | "rate" | "form" | "badLink" | "emailOff"; done?: boolean };

export async function loginAction(_: AuthResult, fd: FormData): Promise<AuthResult> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const ip = await clientKey();
  if (!(await hit(`login:${ip}`, 20, 900)) || !(await hit(`login:${email.slice(0, 200)}`, 8, 900))) return { ok: false, error: "rate" };
  const [u] = await db.select({ id: s.users.id, hash: s.users.passwordHash, disabled: s.users.disabled, role: s.roles.key }).from(s.users).innerJoin(s.roles, eq(s.roles.id, s.users.roleId)).where(eq(s.users.email, email));
  const good = await verifyPassword(String(fd.get("password") ?? "").slice(0, 200), u?.hash);
  if (!good || !u || u.disabled) return { ok: false, error: "badLogin" };
  await createSession(u.id);
  redirect(u.role === "student" ? `/${loc(fd.get("locale"))}/portal` : "/admin");
}
export async function logoutAction(fd: FormData) {
  await destroySession();
  redirect(String(fd.get("to")) === "admin" ? "/admin/login" : `/${loc(fd.get("locale"))}`);
}

export async function registerAction(_: AuthResult, fd: FormData): Promise<AuthResult> {
  const name = String(fd.get("name") ?? "").trim(), email = String(fd.get("email") ?? "").trim().toLowerCase(), password = String(fd.get("password") ?? ""), locale = loc(fd.get("locale"));
  if (fd.get("website")) return { ok: true, done: true };
  if (!name || name.length > 120 || !isEmail(email) || password.length < 10 || password.length > 200) return { ok: false, error: "form" };
  if (!(await hit(`register:${await clientKey()}`, 5, 3600))) return { ok: false, error: "rate" };
  const passwordHash = await hashPassword(password);
  const [role] = await db.select().from(s.roles).where(eq(s.roles.key, "student"));
  const [u] = await db.insert(s.users).values({ name, email, passwordHash, roleId: role.id, locale }).onConflictDoNothing().returning();
  // The same answer whether or not the address was taken.
  if (u) await sendVerification(u.id, u.email, name, locale);
  return integrations().email ? { ok: true, done: true } : { ok: true, done: true, error: "emailOff" };
}
async function sendVerification(id: string, email: string, name: string, locale: Locale) {
  return notify({ template: "verify_email", to: email, locale, secret: true, vars: { name, link: `${siteUrl()}/${locale}/verify?token=${await issueToken(id, "verify", 48)}` } });
}
export async function resendVerification(): Promise<AuthResult> {
  const u = await getUser();
  if (!u || u.verified) return { ok: true, done: true };
  if (!(await hit(`verify:${u.id}`, 3, 3600))) return { ok: false, error: "rate" };
  return (await sendVerification(u.id, u.email, u.name, loc(u.locale))) === "sent" ? { ok: true, done: true } : { ok: false, error: "emailOff" };
}
export async function verifyAction(_: AuthResult, fd: FormData): Promise<AuthResult> {
  if (!(await hit(`verify-try:${await clientKey()}`, 10, 900))) return { ok: false, error: "rate" };
  const token = String(fd.get("token") ?? "");
  // The password proves that the person holding the mailbox also opened the account. Without it, somebody could
  // register another person's address, wait for them to click the link, and then read their requests.
  const owner = await peekToken(token, "verify");
  if (!owner) return { ok: false, error: "badLink" };
  const [row] = await db.select({ hash: s.users.passwordHash }).from(s.users).where(eq(s.users.id, owner));
  if (!(await verifyPassword(String(fd.get("password") ?? "").slice(0, 200), row.hash))) return { ok: false, error: "badLogin" };
  const id = await consumeToken(token, "verify");
  if (!id) return { ok: false, error: "badLink" };
  const [u] = await db.update(s.users).set({ emailVerifiedAt: new Date() }).where(eq(s.users.id, id)).returning();
  await linkHistory(u.id, u.email);
  return { ok: true, done: true };
}
/** Once the mailbox is proven, earlier requests made with it join the account. */
async function linkHistory(userId: string, email: string) {
  const [c] = await db.update(s.customers).set({ userId }).where(eq(s.customers.email, email)).returning();
  if (!c) return;
  const mine = await db.select({ id: s.bookings.id }).from(s.bookings).where(and(eq(s.bookings.customerId, c.id), isNotNull(s.bookings.courseId)));
  for (const b of mine) await db.update(s.enrollments).set({ userId }).where(eq(s.enrollments.bookingId, b.id));
}

export async function forgotAction(_: AuthResult, fd: FormData): Promise<AuthResult> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!isEmail(email)) return { ok: false, error: "form" };
  if (!(await hit(`forgot:${await clientKey()}`, 5, 3600)) || !(await hit(`forgot:${email}`, 3, 3600))) return { ok: false, error: "rate" };
  if (!integrations().email) return { ok: false, error: "emailOff" };
  const [u] = await db.select().from(s.users).where(and(eq(s.users.email, email), eq(s.users.disabled, false)));
  if (u) await notify({ template: "reset_password", to: email, locale: loc(u.locale), secret: true, vars: { name: u.name, link: `${siteUrl()}/${loc(u.locale)}/reset?token=${await issueToken(u.id, "reset", 2)}` } });
  return { ok: true, done: true };
}
export async function resetAction(_: AuthResult, fd: FormData): Promise<AuthResult> {
  const password = String(fd.get("password") ?? "");
  if (password.length < 10 || password.length > 200) return { ok: false, error: "form" };
  if (!(await hit(`reset:${await clientKey()}`, 10, 3600))) return { ok: false, error: "rate" };
  const id = await consumeToken(String(fd.get("token") ?? ""), "reset");
  if (!id) return { ok: false, error: "badLink" };
  // The link was delivered to the mailbox (or handed over by an admin), which verifies the address.
  const [u] = await db.update(s.users).set({ passwordHash: await hashPassword(password), emailVerifiedAt: new Date() }).where(eq(s.users.id, id)).returning();
  await db.delete(s.sessions).where(eq(s.sessions.userId, id));
  await linkHistory(u.id, u.email);
  return { ok: true, done: true };
}
export async function profileAction(_: AuthResult, fd: FormData): Promise<AuthResult> {
  const u = await getUser();
  const name = String(fd.get("name") ?? "").trim(), phone = String(fd.get("phone") ?? "").trim(), password = String(fd.get("password") ?? "");
  if (!u || !name || name.length > 120 || (phone && !/^\+?[\d\s()-]{6,20}$/.test(phone))) return { ok: false, error: "form" };
  if (password) {
    const [row] = await db.select({ hash: s.users.passwordHash }).from(s.users).where(eq(s.users.id, u.id));
    if (password.length < 10 || password.length > 200) return { ok: false, error: "form" };
    if (!(await hit(`pw:${u.id}`, 8, 900))) return { ok: false, error: "rate" };
    if (!(await verifyPassword(String(fd.get("current") ?? ""), row.hash))) return { ok: false, error: "badLogin" };
  }
  await db.update(s.users).set({ name, phone: phone || null, ...(password ? { passwordHash: await hashPassword(password) } : {}) }).where(eq(s.users.id, u.id));
  if (password) { await db.delete(s.sessions).where(eq(s.sessions.userId, u.id)); await createSession(u.id); }
  return { ok: true, done: true };
}

/** Used by the admin toolbar. */
export async function refreshSite() {
  if (can(await getUser(), "content.write")) bustCache();
}