import { and, eq, gte, inArray, lt } from "drizzle-orm";
import Link from "next/link";
import { Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, query, type Search } from "@/lib/admin";
import { addDays, dateKey, timeKey, TZ, weekday, zoned } from "@/lib/time";

export default async function Calendar({ searchParams }: Search) {
  const { a, lang } = await adminPage("bookings.read");
  const { one } = await query(searchParams);
  const today = dateKey(new Date(), TZ);
  const view = ["day", "week", "month"].includes(one("view")) ? one("view") : "month";
  const date = /^\d{4}-\d\d-\d\d$/.test(one("date")) && !Number.isNaN(Date.parse(one("date"))) ? one("date") : today;
  const monday = (d: string) => addDays(d, -((weekday(d) + 6) % 7));
  const first = `${date.slice(0, 7)}-01`;
  const nextMonth = addDays(first, 32).slice(0, 7);
  const start = view === "day" ? date : monday(view === "week" ? date : first);
  const count = view === "day" ? 1 : view === "week" ? 7 : Math.ceil(((Date.parse(`${nextMonth}-01`) - Date.parse(start)) / 864e5) / 7) * 7;
  const days = Array.from({ length: count }, (_, i) => addDays(start, i));
  const from = zoned(start, "00:00", TZ), to = zoned(addDays(start, count), "00:00", TZ);
  const b = s.bookings;
  const [rows, classes, rules, exceptions] = await Promise.all([
    db.select({ b, name: s.customers.name }).from(b).innerJoin(s.customers, eq(s.customers.id, b.customerId)).where(and(gte(b.startsAt, from), lt(b.startsAt, to), inArray(b.status, ["pending", "under_review", "info_requested", "approved", "awaiting_payment", "partially_paid", "paid", "confirmed", "rescheduled", "completed"]))).orderBy(b.startsAt),
    db.select({ x: s.classSessions, group: s.cohorts.name }).from(s.classSessions).innerJoin(s.cohorts, eq(s.cohorts.id, s.classSessions.cohortId)).where(and(gte(s.classSessions.startsAt, from), lt(s.classSessions.startsAt, to), eq(s.classSessions.status, "published"))).orderBy(s.classSessions.startsAt),
    db.select().from(s.availabilityRules).where(eq(s.availabilityRules.status, "published")), db.select().from(s.availabilityExceptions).where(eq(s.availabilityExceptions.status, "published")),
  ]);
  const step = view === "day" ? 1 : 7;
  const url = (d: string, v = view) => `/admin/calendar?view=${v}&date=${d}`;
  const prev = view === "month" ? `${addDays(first, -1).slice(0, 7)}-01` : addDays(date, -step), next = view === "month" ? `${nextMonth}-01` : addDays(date, step);
  const loc = lang === "hy" ? "hy" : "en-GB";
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(loc, { ...o, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  const heading = view === "month" ? fmt(first, { month: "long", year: "numeric" }) : view === "day" ? fmt(date, { dateStyle: "full" }) : `${fmt(start, { day: "numeric", month: "short" })} – ${fmt(addDays(start, 6), { day: "numeric", month: "short", year: "numeric" })}`;
  return (
    <>
      <Top title={a("Calendar")}><Link className="btn" href="/admin/c/availabilityRules">{a("Working hours")}</Link><Link className="btn" href="/admin/c/availabilityExceptions">{a("Days off and exceptions")}</Link></Top>
      <div className="top"><div className="row"><Link className="btn sm" href={url(prev)}>{a("Previous")}</Link><Link className="btn sm" href={url(today)}>{a("Today")}</Link><Link className="btn sm" href={url(next)}>{a("Next")}</Link><h2>{heading}</h2></div>
        <nav className="tabs">{[["day", "Day"], ["week", "Week"], ["month", "Month"]].map(([v, l]) => <Link key={v} href={url(date, v)} aria-current={v === view ? "page" : undefined}>{a(l)}</Link>)}</nav></div>
      <div className={`cal${view === "day" ? " day" : ""}`}>
        {view !== "day" && [1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="dow">{a(`d${d}`)}</div>)}
        {days.map((d) => {
          const ex = exceptions.filter((e) => e.date === d);
          const hours = ex.length ? ex.filter((e) => !e.closed) : rules.filter((r) => r.weekday === weekday(d));
          return (
            <div key={d} className={[view === "month" && d.slice(0, 7) !== first.slice(0, 7) && "out", d === today && "today", !hours.length && "off"].filter(Boolean).join(" ")}>
              <Link href={url(d, "day")}>{view === "month" ? Number(d.slice(8)) : fmt(d, { day: "numeric", month: "short", weekday: "short" })}</Link>
              {view !== "month" && <p className="mute small">{hours.map((h) => `${h.startTime}–${h.endTime}`).join(", ") || ex[0]?.note || a("Closed all day")}</p>}
              {rows.filter((r) => dateKey(r.b.startsAt!, TZ) === d).map(({ b: x, name }) => <Link key={x.id} className={`ev${x.blocksCalendar || x.status === "completed" ? "" : " soft"}`} href={`/admin/bookings/${x.id}`}>{timeKey(x.startsAt!, TZ)}–{timeKey(x.endsAt!, TZ)} {name}<br />{x.subject}{!x.blocksCalendar && x.status !== "completed" && ` (${a("Not confirmed")})`}</Link>)}
              {classes.filter((c) => dateKey(c.x.startsAt, TZ) === d).map((c) => <Link key={c.x.id} className="ev class" href={`/admin/c/classSessions/${c.x.id}`}>{timeKey(c.x.startsAt, TZ)} {a("Class")}: {c.group}<br />{c.x.title}</Link>)}
            </div>);
        })}
      </div>
    </>
  );
}
