import { EDUCATION_TYPES, type BookingStatus, type BookingType, type CourseKind } from "./types";
import { addDays, dateKey, weekday, zoned } from "./time";

export const isEducation = (t: string): t is CourseKind => (EDUCATION_TYPES as readonly string[]).includes(t);
/** Types whose visitor may pick a time slot. Others are scheduled by the admin after review. */
export const usesSlots = (t: string) => t === "consultation" || t === "partnership_consultation" || t === "individual_lesson";

const NEXT: Record<BookingStatus, BookingStatus[]> = {
  draft: ["pending", "cancelled"],
  pending: ["under_review", "info_requested", "approved", "rejected", "cancelled", "expired"],
  under_review: ["info_requested", "approved", "rejected", "cancelled"],
  info_requested: ["under_review", "approved", "rejected", "cancelled", "expired"],
  approved: ["awaiting_payment", "partially_paid", "paid", "confirmed", "rescheduled", "cancelled"],
  rejected: ["under_review"],
  awaiting_payment: ["partially_paid", "paid", "confirmed", "rescheduled", "cancelled", "expired"],
  partially_paid: ["paid", "confirmed", "rescheduled", "cancelled"],
  paid: ["confirmed", "completed", "rescheduled", "cancelled"],
  confirmed: ["awaiting_payment", "partially_paid", "paid", "completed", "rescheduled", "cancelled"],
  rescheduled: ["awaiting_payment", "partially_paid", "paid", "confirmed", "completed", "rescheduled", "cancelled"],
  completed: [],
  cancelled: ["under_review"],
  expired: ["under_review"],
};
/** Reached only through recorded payments, never by picking a status. */
const PAYMENT_ONLY: BookingStatus[] = ["paid", "partially_paid"];

export const canMove = (from: BookingStatus, to: BookingStatus) => NEXT[from].includes(to);
export function manualMoves(b: { status: string; priceTotal: number | null; startsAt: Date | null }) {
  return NEXT[b.status as BookingStatus].filter((s) =>
    !PAYMENT_ONLY.includes(s) && s !== "rescheduled" && s !== "expired" && !(s === "awaiting_payment" && !(b.priceTotal && b.priceTotal > 0)));
}

/** Statuses that occupy the owner's time and a seat in a group. */
export const HOLDING: BookingStatus[] = ["approved", "awaiting_payment", "partially_paid", "paid", "confirmed", "rescheduled", "completed"];
export const holds = (s: string) => (HOLDING as string[]).includes(s);
/** Statuses that open course content to the student. */
export const grantsAccess = (s: string) => s === "paid" || s === "confirmed" || s === "completed";

export function paymentStatus(total: number | null, paid: number): "paid" | "partially_paid" | null {
  if (paid <= 0) return null;
  return total !== null && paid + 0.001 >= total ? "paid" : "partially_paid";
}
/** What the customer should pay next: the deposit first (if configured), then the rest. */
export function amountDue(total: number | null, deposit: number | null, paid: number) {
  if (!total || paid >= total) return 0;
  return deposit && paid < deposit ? deposit - paid : total - paid;
}

export type Rule = { weekday: number; startTime: string; endTime: string; bookingType: string | null };
export type Exception = { date: string; closed: boolean; startTime: string | null; endTime: string | null };
export type Busy = { start: Date; end: Date };

export function computeSlots(o: {
  type: BookingType; durationMin: number; days: number; now: Date; tz: string; noticeHours: number; bufferMin: number;
  rules: Rule[]; exceptions: Exception[]; busy: Busy[];
}): Date[] {
  const out: Date[] = [];
  const earliest = o.now.getTime() + o.noticeHours * 36e5;
  const today = dateKey(o.now, o.tz);
  const buffer = o.bufferMin * 60000;
  // Hours set for this booking type replace the general ones.
  const own = o.rules.filter((r) => r.bookingType === o.type);
  const rules = own.length ? own : o.rules.filter((r) => !r.bookingType);
  for (let i = 0; i <= o.days; i++) {
    const day = addDays(today, i);
    const special = o.exceptions.filter((e) => e.date === day);
    if (special.some((e) => e.closed)) continue;
    const windows = special.length ? special : rules.filter((r) => r.weekday === weekday(day));
    for (const w of windows) {
      if (!w.startTime || !w.endTime) continue;
      const end = zoned(day, w.endTime, o.tz).getTime();
      for (let t = zoned(day, w.startTime, o.tz).getTime(); t + o.durationMin * 60000 <= end; t += o.durationMin * 60000 + buffer) {
        const stop = t + o.durationMin * 60000;
        if (t >= earliest && !o.busy.some((b) => t < b.end.getTime() + buffer && stop + buffer > b.start.getTime())) out.push(new Date(t));
      }
    }
  }
  return [...new Set(out.map(Number))].sort((a, b) => a - b).map((n) => new Date(n));
}