import "server-only";
import { randomInt } from "node:crypto";
import { and, count, eq, gte, inArray, isNotNull, lt, ne, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { audit } from "./audit";
import { issueToken, newToken } from "./auth";
import { amountDue, canMove, computeSlots, grantsAccess, holds, HOLDING, isEducation, paymentStatus, usesSlots } from "./booking-rules";
import { siteUrl } from "./env";
import { formatDate } from "./i18n";
import { notify } from "./notify";
import { getSettings } from "./settings";
import { TZ } from "./time";
import type { BookingStatus, BookingType, FormField, Locale } from "./types";

const { bookings, customers, cohorts, enrollments, payments, activity, users, roles } = schema;
export type Booking = typeof bookings.$inferSelect;

export class BookingError extends Error {
  constructor(public code: "conflict" | "full" | "closed" | "transition" | "notFound" | "slot" | "amount") { super(code); }
}
/** drizzle wraps driver errors; the SQLSTATE sits on the cause. */
const sqlState = (e: unknown): string | undefined => {
  const x = e as { code?: string; cause?: unknown } | undefined;
  return x?.code ?? (x?.cause ? sqlState(x.cause) : undefined);
};
async function guard<T>(fn: () => Promise<T>) {
  try { return await fn(); } catch (e) {
    if (sqlState(e) === "23P01") throw new BookingError("conflict");
    throw e;
  }
}

export async function getSlots(type: BookingType, durationMin?: number | null) {
  const s = (await getSettings()).booking;
  const now = new Date();
  const [rules, exceptions, busy] = await Promise.all([
    db.select().from(schema.availabilityRules).where(eq(schema.availabilityRules.status, "published")),
    db.select().from(schema.availabilityExceptions).where(eq(schema.availabilityExceptions.status, "published")),
    db.select({ start: bookings.startsAt, end: bookings.endsAt }).from(bookings)
      .where(and(eq(bookings.blocksCalendar, true), isNotNull(bookings.startsAt), gte(bookings.endsAt, now))),
  ]);
  return computeSlots({
    type, durationMin: durationMin || s.defaultDurationMin, days: s.horizonDays, now, tz: TZ, noticeHours: s.noticeHours, bufferMin: s.bufferMin,
    rules, exceptions, busy: busy.map((b) => ({ start: b.start!, end: b.end! })),
  });
}

export const seatsTaken = async (cohortId: string, tx: Tx | typeof db = db, except?: string) =>
  (await tx.select({ n: count() }).from(bookings)
    .where(and(eq(bookings.cohortId, cohortId), inArray(bookings.status, HOLDING), except ? ne(bookings.id, except) : undefined)))[0].n;

/** Locks the group row, so two approvals cannot both take the last seat. */
async function assertSeat(tx: Tx, cohortId: string, except?: string) {
  const [c] = await tx.select().from(cohorts).where(eq(cohorts.id, cohortId)).for("update");
  if (!c) throw new BookingError("notFound");
  if ((await seatsTaken(cohortId, tx, except)) >= c.capacity) throw new BookingError("full");
}

export async function upsertCustomer(tx: Tx, c: { name: string; email: string; phone?: string | null; company?: string | null; locale: Locale; preferredContact?: string | null; userId?: string | null }) {
  const email = c.email.toLowerCase();
  // An anonymous form may fill gaps in an existing profile but never overwrite it.
  const [row] = await tx.insert(customers).values({ ...c, email }).onConflictDoUpdate({
    target: customers.email,
    set: {
      phone: sql`coalesce(${customers.phone}, excluded.phone)`, company: sql`coalesce(${customers.company}, excluded.company)`,
      preferredContact: sql`coalesce(excluded.preferred_contact, ${customers.preferredContact})`,
      userId: sql`coalesce(${customers.userId}, excluded.user_id)`, locale: c.locale, archived: false, updatedAt: new Date(),
    },
  }).returning();
  return row;
}

export type NewBooking = {
  type: BookingType; customer: Parameters<typeof upsertCustomer>[1]; subject: string; answers: Record<string, unknown>; fields: FormField[]; locale: Locale;
  serviceId?: string | null; packageId?: string | null; courseId?: string | null; cohortId?: string | null;
  startsAt?: Date | null; durationMin?: number | null; priceTotal?: number | null; deposit?: number | null; currency?: string; autoConfirm?: boolean;
};

export async function createBooking(b: NewBooking) {
  let endsAt: Date | null = null;
  if (b.startsAt) {
    const free = usesSlots(b.type) && (await getSlots(b.type, b.durationMin)).some((s) => s.getTime() === b.startsAt!.getTime());
    if (!free) throw new BookingError("slot");
    endsAt = new Date(b.startsAt.getTime() + (b.durationMin || (await getSettings()).booking.defaultDurationMin) * 60000);
  }
  // Only a service explicitly set to auto-confirm, with a concrete free slot, skips review.
  const auto = Boolean(b.autoConfirm && b.startsAt && !isEducation(b.type));
  const row = await guard(() => db.transaction(async (tx) => {
    if (b.cohortId) {
      await assertSeat(tx, b.cohortId);
      const [c] = await tx.select().from(cohorts).where(eq(cohorts.id, b.cohortId));
      if (c.courseId !== b.courseId || c.status !== "published") throw new BookingError("notFound");
      if (c.enrollmentDeadline && c.enrollmentDeadline < new Date()) throw new BookingError("closed");
    }
    const customer = await upsertCustomer(tx, b.customer);
    const [created] = await tx.insert(bookings).values({
      reference: `GA-${new Date().getFullYear().toString().slice(2)}${randomInt(100000, 999999)}`, publicToken: newToken(),
      type: b.type, status: auto ? "confirmed" : "pending", customerId: customer.id, serviceId: b.serviceId, packageId: b.packageId, courseId: b.courseId, cohortId: b.cohortId,
      subject: b.subject, answers: b.answers, fields: b.fields, startsAt: b.startsAt, endsAt, blocksCalendar: auto,
      priceTotal: b.priceTotal, deposit: b.deposit, currency: b.currency ?? "AMD", locale: b.locale,
    }).returning();
    if (b.courseId) await tx.insert(enrollments).values({ bookingId: created.id, courseId: b.courseId, cohortId: b.cohortId, userId: b.customer.userId ?? null });
    await tx.insert(activity).values({ bookingId: created.id, customerId: customer.id, kind: "status", internal: false, body: created.status });
    return created;
  }));
  const vars = await bookingVars(row);
  await Promise.all([
    notify({ template: auto ? "booking_confirmed" : "booking_received", to: b.customer.email, locale: b.locale, vars, bookingId: row.id }),
    notify({ template: "admin_new_request", to: process.env.ADMIN_NOTIFY_EMAIL, locale: "hy", vars: { ...vars, link: `${siteUrl()}/admin/bookings/${row.id}` }, bookingId: row.id }),
  ]);
  return row;
}

export const fmtMoney = (n: number | null | undefined, currency = "AMD") => (n == null ? "" : `${n.toLocaleString("en-US").replace(/,/g, "\u00a0")} ${currency === "AMD" ? "֏" : currency}`);
export const fmtWhen = (d: Date | null | undefined, locale: string) => formatDate(d, locale as Locale, true);

export async function bookingVars(b: Booking): Promise<Record<string, string>> {
  const [c] = await db.select().from(customers).where(eq(customers.id, b.customerId));
  const paid = await paidTotal(b.id);
  return {
    name: c.name, email: c.email, reference: b.reference, subject: b.subject, date: fmtWhen(b.startsAt, b.locale),
    amount: fmtMoney(amountDue(b.priceTotal, b.deposit, paid), b.currency), link: `${siteUrl()}/${b.locale}/request/${b.publicToken}`,
  };
}

export const paidTotal = async (bookingId: string, tx: Tx | typeof db = db) =>
  Number((await tx.select({ s: sql<string>`coalesce(sum(${payments.amount}), 0)` }).from(payments).where(and(eq(payments.bookingId, bookingId), eq(payments.status, "paid"))))[0].s);

const MAIL: Partial<Record<BookingStatus, string>> = {
  approved: "booking_approved", rejected: "booking_rejected", info_requested: "info_request", awaiting_payment: "payment_instructions",
  confirmed: "booking_confirmed", cancelled: "booking_cancelled", rescheduled: "booking_rescheduled", paid: "payment_confirmed", partially_paid: "payment_confirmed",
};

async function applyStatus(tx: Tx, b: Booking, to: BookingStatus, patch: Partial<Booking> = {}) {
  if (!canMove(b.status as BookingStatus, to)) throw new BookingError("transition");
  if (b.cohortId && holds(to) && !holds(b.status)) await assertSeat(tx, b.cohortId, b.id);
  const startsAt = patch.startsAt ?? b.startsAt;
  const [row] = await tx.update(bookings).set({ ...patch, status: to, blocksCalendar: Boolean(startsAt) && holds(to) && to !== "completed" }).where(eq(bookings.id, b.id)).returning();
  if (b.courseId) {
    const status = to === "completed" ? "completed" : grantsAccess(to) ? "active" : ["rejected", "cancelled", "expired"].includes(to) ? "cancelled" : undefined;
    if (status) await tx.update(enrollments).set({ status, completedAt: status === "completed" ? new Date() : null }).where(eq(enrollments.bookingId, b.id));
    else if (["under_review", "pending"].includes(to)) await tx.update(enrollments).set({ status: "pending" }).where(eq(enrollments.bookingId, b.id));
  }
  return row;
}

/**
 * Course access is tied to a verified mailbox. If the student has no usable account,
 * one is created and a set-password link is mailed; following it proves ownership.
 */
async function ensureStudent(b: Booking) {
  const [e] = await db.select().from(enrollments).where(eq(enrollments.bookingId, b.id));
  if (!e || e.userId) return null;
  const [c] = await db.select().from(customers).where(eq(customers.id, b.customerId));
  let [u] = await db.select().from(users).where(eq(users.email, c.email));
  let invite: string | null = null;
  if (!u) {
    const [role] = await db.select().from(roles).where(eq(roles.key, "student"));
    [u] = await db.insert(users).values({ email: c.email, name: c.name, phone: c.phone, roleId: role.id, locale: b.locale }).returning();
  }
  if (!u.emailVerifiedAt) {
    invite = `${siteUrl()}/${b.locale}/reset?token=${await issueToken(u.id, "reset", 24 * 7)}`;
    await notify({ template: "student_invite", to: u.email, locale: b.locale as Locale, vars: { name: c.name, subject: b.subject, link: invite }, bookingId: b.id, secret: true });
  }
  await db.update(enrollments).set({ userId: u.id }).where(eq(enrollments.id, e.id));
  await db.update(customers).set({ userId: u.id }).where(eq(customers.id, c.id));
  return invite;
}

export async function changeStatus(id: string, to: BookingStatus, o: { userId?: string | null; message?: string; startsAt?: Date; durationMin?: number } = {}) {
  const row = await guard(() => db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, id)).for("update");
    if (!b) throw new BookingError("notFound");
    const patch: Partial<Booking> = {};
    if (o.startsAt) {
      const old = b.startsAt && b.endsAt ? b.endsAt.getTime() - b.startsAt.getTime() : 45 * 60000;
      patch.startsAt = o.startsAt;
      patch.endsAt = new Date(o.startsAt.getTime() + (o.durationMin ? o.durationMin * 60000 : old));
      patch.reminderSentAt = null;
    }
    const next = await applyStatus(tx, b, to, patch);
    await tx.insert(activity).values({ bookingId: id, customerId: b.customerId, kind: "status", internal: false, body: to, userId: o.userId });
    if (o.message) await tx.insert(activity).values({ bookingId: id, customerId: b.customerId, kind: "message_out", internal: false, body: o.message, userId: o.userId });
    await audit(o.userId ?? null, `status:${to}`, "bookings", id, b.reference, tx);
    return next;
  }));
  const invite = grantsAccess(to) ? await ensureStudent(row) : null;
  const vars = await bookingVars(row);
  const template = isEducation(row.type) && to === "confirmed" ? "enrollment_confirmed" : MAIL[to];
  const mail = template ? await notify({ template, to: vars.email, locale: row.locale as Locale, vars: { ...vars, message: o.message ?? "" }, bookingId: id }) : null;
  return { booking: row, mail, invite };
}

/** Set a time without changing status; the same DB constraint applies. */
export async function setSchedule(id: string, startsAt: Date, durationMin: number, userId: string) {
  const [b] = await db.select().from(bookings).where(eq(bookings.id, id));
  if (!b) throw new BookingError("notFound");
  if (b.startsAt && holds(b.status)) return changeStatus(id, "rescheduled", { startsAt, durationMin, userId });
  await guard(() => db.update(bookings).set({ startsAt, endsAt: new Date(startsAt.getTime() + durationMin * 60000), blocksCalendar: holds(b.status) && b.status !== "completed", reminderSentAt: null }).where(eq(bookings.id, id)));
  await audit(userId, "schedule", "bookings", id, startsAt.toISOString());
  return null;
}

/** The only place money becomes "paid": called by an authorised admin or a verified provider callback. */
export async function settlePayment(paymentId: string, o: { userId?: string; ref?: string }) {
  const done = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!p) throw new BookingError("notFound");
    if (p.status === "paid") return null; // repeated callback
    if (p.status === "refunded") throw new BookingError("transition");
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, p.bookingId)).for("update");
    await tx.update(payments).set({ status: "paid", paidAt: new Date(), confirmedBy: o.userId, transactionRef: o.ref ?? p.transactionRef }).where(eq(payments.id, paymentId));
    const to = paymentStatus(b.priceTotal, await paidTotal(b.id, tx));
    // A payment recorded against an already confirmed/completed booking must not move it backwards.
    const row = to && to !== b.status && !["confirmed", "completed"].includes(b.status) && canMove(b.status as BookingStatus, to) ? await applyStatus(tx, b, to) : b;
    if (row !== b) await tx.insert(activity).values({ bookingId: b.id, customerId: b.customerId, kind: "status", internal: false, body: row.status, userId: o.userId });
    await audit(o.userId ?? null, "payment:paid", "payments", paymentId, `${p.amount} ${p.currency} ${p.provider}`, tx);
    return { row, amount: p.amount, currency: p.currency };
  });
  if (!done) return null;
  const invite = grantsAccess(done.row.status) ? await ensureStudent(done.row) : null;
  const vars = await bookingVars(done.row);
  await notify({ template: "payment_confirmed", to: vars.email, locale: done.row.locale as Locale, vars: { ...vars, amount: fmtMoney(done.amount, done.currency) }, bookingId: done.row.id });
  return { invite };
}

export async function runMaintenance(now = new Date()) {
  const s = (await getSettings()).booking;
  const stale = await db.select({ id: bookings.id, startsAt: bookings.startsAt, createdAt: bookings.createdAt }).from(bookings).where(inArray(bookings.status, ["pending", "info_requested"]));
  let expired = 0, reminded = 0;
  for (const b of stale) {
    const old = s.expirePendingDays > 0 && b.createdAt.getTime() < now.getTime() - s.expirePendingDays * 864e5;
    if ((b.startsAt && b.startsAt < now) || old) { await changeStatus(b.id, "expired"); expired++; }
  }
  const soon = await db.select().from(bookings).where(and(eq(bookings.blocksCalendar, true), gte(bookings.startsAt, now), lt(bookings.startsAt, new Date(now.getTime() + 36 * 36e5)), sql`${bookings.reminderSentAt} is null`));
  for (const b of soon) {
    const vars = await bookingVars(b);
    if ((await notify({ template: "booking_reminder", to: vars.email, locale: b.locale as Locale, vars, bookingId: b.id })) === "sent") {
      await db.update(bookings).set({ reminderSentAt: now }).where(eq(bookings.id, b.id));
      reminded++;
    }
  }
  await db.delete(schema.sessions).where(lt(schema.sessions.expiresAt, now));
  await db.delete(schema.authTokens).where(lt(schema.authTokens.expiresAt, now));
  await db.delete(schema.rateLimits).where(lt(schema.rateLimits.resetAt, now));
  return { expired, reminded };
}