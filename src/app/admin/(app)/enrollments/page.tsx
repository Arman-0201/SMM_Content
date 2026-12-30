import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { Filters, Pager, Status, Table, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";
import { isUuid } from "@/lib/docs";

const SIZE = 30;
export default async function Enrollments({ searchParams }: Search) {
  const { a, lang, when } = await adminPage("education.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), status = one("status"), cohort = one("cohort"), e = s.enrollments;
  const where = and(status ? eq(e.status, status) : undefined, isUuid(cohort) ? eq(e.cohortId, cohort) : undefined, q ? or(ilike(s.customers.name, like(q)), ilike(s.customers.email, like(q)), ilike(s.bookings.subject, like(q))) : undefined);
  const join = <T,>(x: T) => x;
  const [[{ n }], rows, cohorts] = await Promise.all([
    db.select({ n: count() }).from(e).innerJoin(s.bookings, eq(s.bookings.id, e.bookingId)).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).where(where),
    join(db.select({ e, b: s.bookings, c: s.customers, g: s.cohorts.name }).from(e).innerJoin(s.bookings, eq(s.bookings.id, e.bookingId)).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).leftJoin(s.cohorts, eq(s.cohorts.id, e.cohortId)).where(where).orderBy(desc(e.createdAt)).limit(SIZE).offset((page - 1) * SIZE)),
    db.select({ id: s.cohorts.id, name: s.cohorts.name }).from(s.cohorts),
  ]);
  return (
    <>
      <Top title={a("Enrollments")} />
      <Filters lang={lang} q={q} selects={[{ name: "status", label: "Status", value: status, options: ["pending", "active", "completed", "cancelled"].map((x) => [x, a(x)]) }, { name: "cohort", label: "Group", value: cohort, options: cohorts.map((g) => [g.id, g.name]) }]} />
      <Table lang={lang} filtered={Boolean(q || status || cohort)} head={["Student", "Program", "Group", "Status", "Booking", "Received"]} rows={rows.map((r) => ({ key: r.e.id, cells: [<span key="n"><Link className="title" href={`/admin/enrollments/${r.e.id}`}>{r.c.name}</Link><br /><span className="mute small">{r.c.email}</span></span>, r.b.subject, r.g ?? "—", <Status key="s" lang={lang} s={r.e.status} />, <Status key="b" lang={lang} s={r.b.status} />, <span key="d" className="mute small">{when(r.e.createdAt)}</span>] }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q, status, cohort }} path="/admin/enrollments" />
    </>
  );
}
